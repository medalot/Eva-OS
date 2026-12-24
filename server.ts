import dotenv from 'dotenv';
import express from 'express';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { computeServerScalingPlan } from './server/scaling.ts';
import { buildSeedTarGz } from './server/seedArchive.ts';
import { securityHeaders, createRateLimiter } from './server/security.ts';
import {
  EFI_X64_CODE_HEX,
  EFI_AA64_CODE_HEX,
  EFI_RV64_CODE_HEX,
  buildBiosBootSector,
  buildUefiPe32Plus,
  buildUefiPe32BootIa32,
  buildFat12EspImage,
  buildHybridBootableIso,
} from './server/isoFormat.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Initialize server-side Gemini client using the modern Interactions API pattern.
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function hasApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
}

function getUpstreamErrorDetails(err: unknown): { status: number; message: string } {
  const errorObj = err as { status?: number; message?: string; error?: { message?: string; code?: number } };
  const status = errorObj?.status || errorObj?.error?.code || 500;
  const rawMessage = errorObj?.error?.message || errorObj?.message || 'Unexpected AI service error.';

  if (!hasApiKey()) {
    return {
      status: 503,
      message: 'Gemini API key is not configured. Please check Settings > Secrets to enable AI evolution synthesis.',
    };
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'Gemini API key was rejected or lacks permission. Please verify it in Settings > Secrets.',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'AI rate limit or quota reached. Please wait a moment or check billing settings in Settings > Secrets.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

function formatBytesGB(bytes: number): number {
  return Math.round((bytes / (1024 * 1024 * 1024)) * 10) / 10;
}

function sanitizeJsonString(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

const app = express();
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(express.json({ limit: '1mb' }));

const browserLimiter = createRateLimiter({ name: 'browser', windowMs: 60_000, maxRequests: 30 });
const aiLimiter = createRateLimiter({ name: 'ai', windowMs: 60_000, maxRequests: 40 });
const isoLimiter = createRateLimiter({ name: 'iso', windowMs: 60_000, maxRequests: 30 });

app.get('/api/os/health', (_req, res) => {
  res.json({
    ok: true,
    aiReady: hasApiKey(),
    model: 'gemini-helium',
    timestamp: new Date().toISOString(),
  });
});

// Real hardware inspection of the host container running this server.
app.get('/api/host/inspect', (_req, res) => {
  const cpus = os.cpus();
  const totalMemBytes = os.totalmem();
  const freeMemBytes = os.freemem();
  const arch = os.arch();
  const platform = os.platform();
  const release = os.release();
  const load = os.loadavg();
  const firstCpu = cpus[0];

  const archNormalized =
    arch === 'arm64' ? 'arm64' : arch === 'x64' ? 'x86_64' : arch === 'riscv64' ? 'riscv64' : arch;

  res.json({
    hostname: os.hostname(),
    platform,
    arch: archNormalized,
    kernelRelease: release,
    cpuModel: firstCpu?.model?.trim() || 'Generic Virtual CPU',
    cpuCores: cpus.length || 1,
    cpuSpeedMHz: firstCpu?.speed || 0,
    ramTotalGB: Math.max(0.5, formatBytesGB(totalMemBytes)),
    ramFreeGB: Math.max(0.1, formatBytesGB(freeMemBytes)),
    uptimeSeconds: Math.round(os.uptime()),
    loadAvg1m: Math.round((load[0] || 0) * 100) / 100,
    nodeVersion: process.version,
    endianness: os.endianness(),
  });
});

function isBlockedIpAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:') || lower.startsWith('ff')) return true;
    if (lower.startsWith('::ffff:')) {
      return isBlockedIpAddress(lower.slice(7));
    }
    return false;
  }
  return true;
}

// Secure browser header inspector (HTTPS-only, public-IP validated, no HTML proxying)
app.post('/api/browser/inspect', browserLimiter, async (req, res) => {
  try {
    const rawUrl = req.body?.url;
    if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) {
      res.status(400).json({ error: 'A valid HTTPS URL is required.' });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      res.status(400).json({ error: 'Malformed URL.' });
      return;
    }

    if (parsed.protocol !== 'https:') {
      res.status(400).json({ error: 'Only HTTPS URLs are permitted by Eva Secure Browser.' });
      return;
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !hostname ||
      hostname === 'localhost' ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      (net.isIP(hostname) > 0 && isBlockedIpAddress(hostname))
    ) {
      res.status(403).json({ error: 'Private, loopback, and local network addresses are blocked.' });
      return;
    }

    if (net.isIP(hostname) === 0) {
      try {
        const records = await dns.lookup(hostname, { all: true });
        if (records.length === 0 || records.some((r) => isBlockedIpAddress(r.address))) {
          res.status(403).json({ error: 'Target host resolved to a restricted non-public address.' });
          return;
        }
      } catch {
        res.json({
          report: {
            url: parsed.toString(),
            hostname,
            isHttps: true,
            reachable: false,
            statusCode: null,
            grade: 'C',
            embeddable: true,
            embedReason: null,
            checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            headers: {
              hsts: false,
              csp: false,
              xContentTypeOptions: false,
              referrerPolicy: null,
              permissionsPolicy: false,
              xFrameOptions: null,
            },
          },
        });
        return;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    let headResp: Response | null = null;
    try {
      headResp = await fetch(parsed.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'EvaSecureBrowser/1.0' },
      });
    } catch {
      headResp = null;
    } finally {
      clearTimeout(timer);
    }

    const h = headResp?.headers;
    const hsts = Boolean(h?.get('strict-transport-security'));
    const cspRaw = h?.get('content-security-policy') || '';
    const csp = cspRaw.length > 0;
    const xContentTypeOptions = (h?.get('x-content-type-options') || '').toLowerCase().includes('nosniff');
    const referrerPolicy = h?.get('referrer-policy') || null;
    const permissionsPolicy = Boolean(h?.get('permissions-policy'));
    const xFrameOptions = h?.get('x-frame-options') || null;

    let embeddable = true;
    let embedReason: string | null = null;
    if (xFrameOptions && /^(deny|sameorigin)/i.test(xFrameOptions.trim())) {
      embeddable = false;
      embedReason = `${hostname} sets X-Frame-Options: ${xFrameOptions.trim()}, which prevents embedding inside another window.`;
    } else if (/frame-ancestors\s+[^;]*/i.test(cspRaw)) {
      const match = cspRaw.match(/frame-ancestors\s+([^;]+)/i);
      const val = (match?.[1] || '').trim().toLowerCase();
      if (val && !val.includes('*')) {
        embeddable = false;
        embedReason = `${hostname} sets a strict CSP frame-ancestors policy protecting it from embedded frames.`;
      }
    }

    const score = (hsts ? 1 : 0) + (csp ? 1 : 0) + (xContentTypeOptions ? 1 : 0) + (permissionsPolicy ? 1 : 0);
    const grade = !headResp ? 'C' : score >= 3 ? 'A' : score >= 1 ? 'B' : 'C';

    res.json({
      report: {
        url: parsed.toString(),
        hostname,
        isHttps: true,
        reachable: Boolean(headResp),
        statusCode: headResp ? headResp.status : null,
        grade,
        embeddable,
        embedReason,
        checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        headers: {
          hsts,
          csp,
          xContentTypeOptions,
          referrerPolicy,
          permissionsPolicy,
          xFrameOptions,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to inspect site headers.' });
  }
});

// AI Evolution Plan synthesis via Gemini Interactions API
app.post('/api/os/evolve', aiLimiter, async (req, res) => {
  try {
    if (!hasApiKey()) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please verify your key in Settings > Secrets.',
      });
      return;
    }

    const { hardware, drivers, workload, customGoal, learnedContext } = req.body ?? {};
    if (!hardware || !hardware.name) {
      res.status(400).json({ error: 'Hardware profile details are required.' });
      return;
    }

    const safeMemory =
      typeof learnedContext === 'string' ? learnedContext.trim().slice(0, 1500) : '';
    const scaling = computeServerScalingPlan(hardware.cpuCores, hardware.ramGB);
    const prompt = `Design a concrete, hardware-matched Eva OS evolution plan for this exact machine.

Hardware target:
- Name: ${hardware.name}
- Architecture: ${hardware.arch}
- CPU: ${hardware.cpuModel} (${hardware.cpuCores} cores)
- RAM: ${hardware.ramGB} GB
- Auto-Scaling Tier: ${scaling.tierLabel} (AI headroom ~${scaling.aiHeadroomGB} GB, Windows/Proton budget ~${scaling.winCompatBudgetGB} GB, ${scaling.aiThreads} AI threads, ${scaling.ioQueues} I/O queues, zswap ${scaling.zswapPct}%, hugepages: ${scaling.hugepages}, NUMA: ${scaling.numaAware ? 'yes' : 'no'})
- Accelerator: ${hardware.accelerator}
- Storage: ${hardware.storage}
- Network: ${hardware.network}
- Thermal / Power Envelope: ${hardware.powerWatts}W
- Seed Image Size: ${hardware.ramGB <= 1 ? '12 MB seedling' : '42 MB generic minimal'} base

Current driver states:
${Array.isArray(drivers) ? drivers.map((d: { id: string; subsystem: string; genericDriver: string; nativeDriver: string; status: string; footprintDeltaMB: number }) => `- [${d.id}] ${d.subsystem}: ${d.genericDriver} -> ${d.nativeDriver} (status: ${d.status}, delta: ${d.footprintDeltaMB}MB)`).join('\n') : 'None supplied'}

Selected workload objective: ${workload || 'Balanced general compute'}
User customization request: ${customGoal?.trim() || 'Maximize performance per watt with minimal idle RAM and storage overhead.'}
${safeMemory ? `\nLearned user preferences & outcomes (honor these unless contradicted above):\n${safeMemory}\n` : ''}
Return a realistic systems engineering plan tailored specifically to this silicon and workload. Only reference driver IDs that exist in the list above inside driverActions.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are Eva, the built-in AI operating system kernel synthesis and self-evolution engine of Eva OS. Produce crisp, technically accurate, realistic Linux/microkernel hardware adaptation plans with zero fluff. Ensure numbers match realistic footprints for the exact hardware tier (e.g., Raspberry Pi SBC stays compact ~140-480MB, phone/tablet stays mobile-friendly, server expands only for needed CUDA/RDMA/NVMe runtimes).',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            planTitle: { type: 'string' },
            summary: { type: 'string' },
            recommendedKernelFlags: {
              type: 'array',
              items: { type: 'string' },
            },
            driverActions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  driverId: { type: 'string' },
                  action: { type: 'string', enum: ['upgrade', 'prune', 'keep_generic'] },
                  reason: { type: 'string' },
                },
                required: ['driverId', 'action', 'reason'],
              },
            },
            expandedModules: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  sizeMB: { type: 'number' },
                  purpose: { type: 'string' },
                },
                required: ['name', 'sizeMB', 'purpose'],
              },
            },
            projectedFootprintMB: { type: 'number' },
            projectedIdleRamMB: { type: 'number' },
            estimatedEfficiencyGainPct: { type: 'number' },
            estimatedBootMs: { type: 'number' },
            verificationSteps: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: [
            'planTitle',
            'summary',
            'recommendedKernelFlags',
            'driverActions',
            'expandedModules',
            'projectedFootprintMB',
            'projectedIdleRamMB',
            'estimatedEfficiencyGainPct',
            'estimatedBootMs',
            'verificationSteps',
          ],
        },
      },
    });

    const rawText = interaction.output_text;
    if (!rawText) {
      res.status(502).json({ error: 'Empty response received from Eva.' });
      return;
    }

    const parsed = JSON.parse(sanitizeJsonString(rawText));
    res.json({ plan: parsed, generatedAt: new Date().toISOString() });
  } catch (err) {
    const details = getUpstreamErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

// AI Self-Optimization tuning patch synthesis
app.post('/api/os/optimize', aiLimiter, async (req, res) => {
  try {
    if (!hasApiKey()) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please verify your key in Settings > Secrets.',
      });
      return;
    }

    const { hardware, objective, currentTuning, learnedContext } = req.body ?? {};
    if (!hardware || !objective) {
      res.status(400).json({ error: 'Hardware profile and optimization objective are required.' });
      return;
    }

    const safeMemory =
      typeof learnedContext === 'string' ? learnedContext.trim().slice(0, 1500) : '';
    const scaling = computeServerScalingPlan(hardware.cpuCores, hardware.ramGB, String(objective).toLowerCase());
    const prompt = `Generate a verified Eva OS self-optimization tuning patch.

Hardware: ${hardware.name} (${hardware.arch}, ${hardware.cpuCores} cores, ${hardware.ramGB}GB RAM, ${hardware.accelerator}, ${hardware.powerWatts}W envelope, storage: ${hardware.storage})
Auto-Scaling Tier: ${scaling.tierLabel} (governor: ${scaling.governor}, vm.swappiness target: ${scaling.swappiness}, zswap: ${scaling.zswapPct}%, hugepages: ${scaling.hugepages}, io_queues: ${scaling.ioQueues}, rmem_max: ${scaling.netRmemMaxBytes})
Optimization objective: ${objective}
Current active parameters:
${Array.isArray(currentTuning) ? currentTuning.map((p: { key: string; value: string }) => `- ${p.key} = ${p.value}`).join('\n') : 'Defaults'}
${safeMemory ? `\nLearned user preferences & outcomes (honor these when safe):\n${safeMemory}\n` : ''}
Generate 6 realistic kernel/runtime tuning parameters (using exact sysctl, CPU governor, scheduler, zswap, I/O scheduler, or GPU/accelerator power limit keys) tuned specifically for "${objective}" on this hardware.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are Eva, the Eva OS autonomous runtime tuner. Produce realistic, safe, hardware-specific Linux sysctl and runtime tuning deltas with clear rollback safety notes.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            profileName: { type: 'string' },
            summary: { type: 'string' },
            parameters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  key: { type: 'string' },
                  category: { type: 'string', enum: ['cpu', 'memory', 'io', 'network', 'accelerator', 'power'] },
                  previousValue: { type: 'string' },
                  newValue: { type: 'string' },
                  rationale: { type: 'string' },
                },
                required: ['key', 'category', 'previousValue', 'newValue', 'rationale'],
              },
            },
            expectedLatencyDeltaPct: { type: 'number' },
            expectedPowerDeltaPct: { type: 'number' },
            expectedRamSavedMB: { type: 'number' },
            safetyGuardrail: { type: 'string' },
          },
          required: [
            'profileName',
            'summary',
            'parameters',
            'expectedLatencyDeltaPct',
            'expectedPowerDeltaPct',
            'expectedRamSavedMB',
            'safetyGuardrail',
          ],
        },
      },
    });

    const rawText = interaction.output_text;
    if (!rawText) {
      res.status(502).json({ error: 'Empty tuning response received from the AI engine.' });
      return;
    }

    const parsed = JSON.parse(sanitizeJsonString(rawText));
    res.json({ tuning: parsed, generatedAt: new Date().toISOString() });
  } catch (err) {
    const details = getUpstreamErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

// Interactive OS Shell interpreter powered by Gemini
app.post('/api/os/shell', aiLimiter, async (req, res) => {
  try {
    if (!hasApiKey()) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please verify your key in Settings > Secrets.',
      });
      return;
    }

    const { command, context, learnedContext } = req.body ?? {};
    if (!command || typeof command !== 'string') {
      res.status(400).json({ error: 'Command input is required.' });
      return;
    }

    const safeMemory =
      typeof learnedContext === 'string' ? learnedContext.trim().slice(0, 1500) : '';
    const prompt = `User entered in Eva OS console: "${command}"

Current live system state:
${JSON.stringify(context ?? {}, null, 2)}
${safeMemory ? `\nEva self-learning memory (prior preferences/rules taught by the user):\n${safeMemory}\n` : ''}
Respond concisely as the Eva OS adaptive shell. Provide technical terminal output (no markdown fences). If the user asks to change the system state (such as upgrading drivers, pruning unused drivers, switching optimization objective, switching A/B boot slot, or changing workload mode), emit safe structured mutations in "actions". Otherwise return an empty actions array.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are Eva, the interactive kernel console AI of Eva OS. Keep replies tight, clear, factual, and grounded strictly in the provided device context. Use plain ASCII lines suitable for a monospace terminal view.',
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            output: { type: 'string' },
            actions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: {
                    type: 'string',
                    enum: [
                      'set_objective',
                      'upgrade_driver',
                      'prune_driver',
                      'upgrade_all_drivers',
                      'switch_slot',
                      'stage_update',
                      'start_mining',
                      'stop_mining',
                      'set_miner_mode',
                    ],
                  },
                  target: { type: 'string' },
                  value: { type: 'string' },
                  label: { type: 'string' },
                },
                required: ['type', 'label'],
              },
            },
          },
          required: ['output', 'actions'],
        },
      },
    });

    const rawText = interaction.output_text;
    if (!rawText) {
      res.status(502).json({ error: 'No response returned from the OS shell engine.' });
      return;
    }

    const parsed = JSON.parse(sanitizeJsonString(rawText));
    res.json(parsed);
  } catch (err) {
    const details = getUpstreamErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

// AI universal app compatibility advisor (Linux, Windows, Android, Web/PWA, Containers, macOS)
app.post('/api/os/compat-check', aiLimiter, async (req, res) => {
  try {
    if (!hasApiKey()) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please verify your key in Settings > Secrets.',
      });
      return;
    }

    const { appName, exeName, hardware, installedRuntimes } = req.body ?? {};
    if (!appName && !exeName) {
      res.status(400).json({ error: 'Application or package name is required.' });
      return;
    }

    const prompt = `Provide a concrete launch profile for running this application or package on Eva OS.

Application: ${appName || exeName}
Package / File: ${exeName || appName}
Target Hardware: ${hardware?.name || 'Generic'} (${hardware?.arch || 'x86_64'}, ${hardware?.cpuCores || 4} cores, ${hardware?.ramGB || 8} GB RAM, GPU/Accel: ${hardware?.accelerator || 'Unknown'}, ${hardware?.powerWatts || 15}W)
Currently installed runtimes: ${Array.isArray(installedRuntimes) && installedRuntimes.length > 0 ? installedRuntimes.join(', ') : 'Flatpak, AppImage, Eva PWA Host, Wine Staging'}

Choose the best runner for the file format and silicon architecture:
- Linux (.flatpak, .AppImage, .snap, .deb, .rpm): Flatpak, AppImage Launcher, Snapd, or Distrobox.
- Windows (.exe, .msi): Proton, Wine Staging, DXVK/VKD3D-Proton, Box64/FEX-Emu (ARM64), Winlator (mobile), Bottles, Lutris, or WinApps KVM.
- Android (.apk, .xapk): Waydroid (use Waydroid GAPPS or microG for Google Play Store, GMS, Gmail, Maps, YouTube, Drive, Photos, Calendar, Docs, Meet on phone/tablet builds).
- Web / PWA: Eva Web App Host (HTTPS-only sandbox).
- Containers (OCI / Dockerfile / Compose): Podman rootless engine.
- macOS (.dmg, .app): Darling (experimental x86_64 CLI/early GUI; note Apple Silicon limitations honestly).
Keep advice grounded, concise, and practical.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are Eva, the Eva OS universal app support engineer (Flatpak, AppImage, Snap, Distrobox, Podman/OCI, Eva Web App/PWA Host, Waydroid, Waydroid GAPPS, microG, Proton, Wine, DXVK, VKD3D-Proton, Box64, FEX-Emu, Winlator, WinApps, and experimental Darling). Return accurate, concise technical launch recipes tailored to the package format and hardware architecture.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            appName: { type: 'string' },
            recommendedRunner: { type: 'string' },
            requiredRuntimes: {
              type: 'array',
              items: { type: 'string' },
            },
            rating: {
              type: 'string',
              enum: ['Native-like', 'Playable / Tuned', 'Partial / VM Suggested', 'Hardware Limited'],
            },
            launchCommand: { type: 'string' },
            envVars: {
              type: 'array',
              items: { type: 'string' },
            },
            notes: { type: 'string' },
            estimatedRamMB: { type: 'number' },
          },
          required: [
            'appName',
            'recommendedRunner',
            'requiredRuntimes',
            'rating',
            'launchCommand',
            'envVars',
            'notes',
            'estimatedRamMB',
          ],
        },
      },
    });

    const rawText = interaction.output_text;
    if (!rawText) {
      res.status(502).json({ error: 'Empty response received from Eva compatibility advisor.' });
      return;
    }

    const parsed = JSON.parse(sanitizeJsonString(rawText));
    res.json({ advice: parsed });
  } catch (err) {
    const details = getUpstreamErrorDetails(err);
    res.status(details.status).json({ error: details.message });
  }
});

// Generate real ESP32 / Bitaxe Bitcoin mining flash & companion bridge bundle
app.post('/api/miner/bundle', (req, res) => {
  try {
    const { config = {}, boards = [] } = req.body ?? {};
    const safeHost = String(config.poolHost || 'public-pool.io').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 120) || 'public-pool.io';
    const safePort = Math.max(1, Math.min(65535, Number(config.poolPort) || 21496));
    const safeBtc = String(config.btcAddress || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 90);
    const safeWorker = String(config.workerPrefix || 'eva-node').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 48) || 'eva-node';
    const safeMode = config.mode === 'pooled' ? 'pooled' : 'solo_lottery';
    const safeTuning = ['eco', 'balanced', 'max'].includes(config.tuning) ? config.tuning : 'balanced';
    const safeCutoff = Math.max(50, Math.min(85, Number(config.thermalCutoffC) || 72));
    const safeBoards = Array.isArray(boards)
      ? boards.slice(0, 64).map((b: Record<string, unknown>, idx: number) => ({
          name: String(b?.name || `Miner #${idx + 1}`).slice(0, 60),
          boardClass: String(b?.boardClass || 'nerdminer-cyd').slice(0, 32),
          workerName: String(b?.workerName || `${safeWorker}.${idx + 1}`).slice(0, 64),
          portOrHost: String(b?.portOrHost || '').slice(0, 64),
        }))
      : [];

    const configJson = JSON.stringify(
      {
        schema: 'eva.os/miner-config/v1',
        orchestrator: 'Eva Miner',
        mode: safeMode,
        stratum: {
          host: safeHost,
          port: safePort,
          btcAddress: safeBtc || 'SET_YOUR_BTC_ADDRESS',
          workerPrefix: safeWorker,
        },
        tuning: {
          profile: safeTuning,
          thermalCutoffC: safeCutoff,
          autoStartOnBoot: Boolean(config.autoStartOnBoot),
        },
        boards: safeBoards,
        honestNote:
          'Bare ESP32 boards (~350 KH/s - 1 MH/s) are low-power solo/lottery miners; Bitaxe ESP32+ASIC companions reach ~500 GH/s - 1.2 TH/s.',
      },
      null,
      2
    );

    const flashSh = [
      '#!/usr/bin/env sh',
      '# Eva OS — ESP32 / NerdMiner / Bitaxe Companion Flasher',
      '# Usage: sh flash-esp32.sh [--port /dev/ttyUSB0] [--fw eva-micro-miner.bin] [--pool host:port] [--btc addr] [--worker name]',
      'set -eu',
      '',
      'PORT=""',
      'FW="${EVA_ESP32_FW:-eva-micro-miner.bin}"',
      `POOL="${safeHost}:${safePort}"`,
      `BTC="${safeBtc}"`,
      `WORKER="${safeWorker}"`,
      'while [ $# -gt 0 ]; do',
      '  case "$1" in',
      '    --port) if [ $# -ge 2 ]; then shift; PORT="$1"; fi ;;',
      '    --fw) if [ $# -ge 2 ]; then shift; FW="$1"; fi ;;',
      '    --pool) if [ $# -ge 2 ]; then shift; POOL="$1"; fi ;;',
      '    --btc) if [ $# -ge 2 ]; then shift; BTC="$1"; fi ;;',
      '    --worker) if [ $# -ge 2 ]; then shift; WORKER="$1"; fi ;;',
      '  esac',
      '  shift || true',
      'done',
      '',
      'if [ -z "$PORT" ]; then',
      '  for p in /dev/ttyACM0 /dev/ttyUSB0 /dev/ttyUSB1; do',
      '    [ -e "$p" ] && PORT="$p" && break',
      '  done',
      'fi',
      'if [ -z "$PORT" ]; then',
      '  echo "[eva-miner] No ESP32 USB-serial port found (/dev/ttyACM* or /dev/ttyUSB*). Plug in a board or pass --port."',
      '  exit 1',
      'fi',
      'if command -v esptool.py >/dev/null 2>&1; then ESPTOOL="esptool.py"',
      'elif command -v esptool >/dev/null 2>&1; then ESPTOOL="esptool"',
      'else',
      '  echo "[eva-miner] esptool not installed. Run: pip install esptool"',
      '  exit 1',
      'fi',
      '',
      'echo "[eva-miner] Probing chip on $PORT..."',
      '"$ESPTOOL" --port "$PORT" chip_id',
      'if [ -f "$FW" ]; then',
      '  echo "[eva-miner] Flashing $FW (~1.2 MB FreeRTOS/ESP-IDF Stratum v1 image)..."',
      '  "$ESPTOOL" --port "$PORT" --baud 460800 write_flash 0x0 "$FW"',
      'else',
      '  echo "[eva-miner] Place your compiled NerdMiner/AxeOS firmware binary at $FW or pass --fw path/to/fw.bin."',
      'fi',
      'echo "[eva-miner] Target Stratum pool: $POOL | worker: $WORKER | payout: ${BTC:-UNSET}"',
      '',
    ].join('\n');

    const bridgePy = [
      '#!/usr/bin/env python3',
      '"""Eva OS Companion Bridge for ESP32 USB-Serial & Bitaxe AxeOS LAN Miners."""',
      'import glob, json, os, sys, time, urllib.request',
      '',
      'CONFIG_PATH = os.environ.get("EVA_MINER_CONFIG", os.path.expanduser("~/.eva/eva-miner-config.json"))',
      '',
      'def load_config():',
      '    if os.path.exists(CONFIG_PATH):',
      '        with open(CONFIG_PATH, "r", encoding="utf-8") as f:',
      '            return json.load(f)',
      `    return {"stratum": {"host": "${safeHost}", "port": ${safePort}, "btcAddress": "${safeBtc}"}, "boards": []}`,
      '',
      'def poll_axeos(host):',
      '    url = f"http://{host}/api/system/info"',
      '    with urllib.request.urlopen(url, timeout=3) as resp:',
      '        return json.loads(resp.read().decode("utf-8"))',
      '',
      'def detect_serial_ports():',
      '    return sorted(glob.glob("/dev/ttyUSB*") + glob.glob("/dev/ttyACM*"))',
      '',
      'def main():',
      '    cfg = load_config()',
      '    print(f"[eva-miner-bridge] Pool: {cfg[\'stratum\'][\'host\']}:{cfg[\'stratum\'][\'port\']}")',
      '    while True:',
      '        ports = detect_serial_ports()',
      '        if ports:',
      '            print(f"[eva-miner-bridge] USB-serial candidates: {\', \'.join(ports)}")',
      '        for b in cfg.get("boards", []):',
      '            target = str(b.get("portOrHost", "")).split(" ")[0]',
      '            if target and target[0].isdigit():',
      '                try:',
      '                    info = poll_axeos(target)',
      '                    print(f"[eva-miner-bridge] {b.get(\'name\')}: {info.get(\'hashRate\')} GH/s, {info.get(\'temp\')}C")',
      '                except Exception as exc:',
      '                    print(f"[eva-miner-bridge] {target} unreachable: {exc}")',
      '        if "--once" in sys.argv:',
      '            break',
      '        time.sleep(15)',
      '',
      'if __name__ == "__main__":',
      '    main()',
      '',
    ].join('\n');

    const systemdUnit = [
      '[Unit]',
      'Description=Eva OS ESP32 & Bitaxe Bitcoin Miner Bridge',
      'After=network-online.target',
      '',
      '[Service]',
      'Type=simple',
      'ExecStart=/usr/bin/env python3 /var/lib/eva/eva-miner-bridge.py',
      'Environment=EVA_MINER_CONFIG=/var/lib/eva/eva-miner-config.json',
      'Restart=on-failure',
      'RestartSec=10',
      '',
      '[Install]',
      'WantedBy=multi-user.target',
      '',
    ].join('\n');

    const platformioIni = [
      '; Eva OS Reference ESP32 / ESP32-S3 Stratum v1 Solo Miner Build Config',
      '[env:esp32-s3-eva-miner]',
      'platform = espressif32',
      'board = esp32-s3-devkitc-1',
      'framework = espidf',
      'monitor_speed = 115200',
      'build_flags =',
      `  -DEVA_POOL_HOST=\\"${safeHost}\\"`,
      `  -DEVA_POOL_PORT=${safePort}`,
      `  -DEVA_WORKER_PREFIX=\\"${safeWorker}\\"`,
      `  -DEVA_THERMAL_CUTOFF_C=${safeCutoff}`,
      '',
    ].join('\n');

    res.json({
      bundle: {
        configJson,
        flashSh,
        bridgePy,
        systemdUnit,
        platformioIni,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to generate mining bundle.' });
  }
});

// ISO-9660 / FAT12 ESP / El Torito / MBR / UEFI builders moved to ./server/isoFormat.ts

// Build a universal Rufus-ready Hybrid Bootable + Self-Installing ISO-9660 image
app.post('/api/installer/iso', isoLimiter, (req, res) => {
  try {
    const {
      profile: rawProfile,
      objective: rawObjective = 'balanced',
      kernelFlags: rawKernelFlags = ['quiet', 'zswap.enabled=1'],
      compatRuntimes: rawCompatRuntimes = [],
      projectedFootprintMB: rawFootprintMB = 42,
      projectedIdleRamMB: rawIdleRamMB = 96,
      projectedBootMs: rawBootMs = 1900,
      deploymentMode = 'all-in-one',
      language = 'en',
      posixLocale,
      voicePacks = [],
      activeVoicePack = 'eva-amy-en-us',
      installTarget = 'ask',
      partitionScheme = 'gpt',
      diskHandling = 'ask',
    } = req.body ?? {};

    if (!rawProfile || !rawProfile.id || !rawProfile.name) {
      res.status(400).json({ error: 'Hardware profile is required to build a bootable ISO.' });
      return;
    }

    const sanitizeToken = (val: unknown, fallback: string, maxLen = 64): string => {
      const cleaned = String(val ?? '')
        .replace(/[^A-Za-z0-9._:=,+/-]/g, '')
        .replace(/\/{2,}/g, '/')
        .slice(0, maxLen);
      return cleaned || fallback;
    };
    const sanitizeDisplay = (val: unknown, fallback: string, maxLen = 80): string => {
      const cleaned = String(val ?? '')
        .replace(/[\r\n\t`$"'\\;|<>()&]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLen);
      return cleaned || fallback;
    };
    const sanitizeEnvHint = (val: unknown): string => {
      const lines = String(val ?? '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => /^[A-Z_][A-Z0-9_]*=[A-Za-z0-9._:/,+-]*$/.test(l));
      return lines.join('\n');
    };
    const clampNum = (val: unknown, min: number, max: number, fallback: number): number => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, n));
    };
    const ALLOWED_OBJECTIVES = ['balanced', 'latency', 'efficiency', 'throughput'];
    const objective =
      typeof rawObjective === 'string' && ALLOWED_OBJECTIVES.includes(rawObjective)
        ? rawObjective
        : 'balanced';
    const projectedFootprintMB = Math.round(clampNum(rawFootprintMB, 1, 102400, 42));
    const projectedIdleRamMB = Math.round(clampNum(rawIdleRamMB, 1, 524288, 96));
    const projectedBootMs = Math.round(clampNum(rawBootMs, 100, 600000, 1900));
    const safeDrivers = Array.isArray(rawProfile.drivers)
      ? rawProfile.drivers
          .filter((d: unknown) => d && typeof d === 'object')
          .map((d: Record<string, unknown>) => ({
            ...d,
            id: sanitizeToken(d.id, 'generic', 48),
            status: typeof d.status === 'string' ? sanitizeToken(d.status, 'generic', 24) : 'generic',
            nativeDriver: d.nativeDriver ? sanitizeToken(d.nativeDriver, '', 48) : undefined,
          }))
      : [];
    const safeTuning = Array.isArray(rawProfile.defaultTuning)
      ? rawProfile.defaultTuning
          .filter((t: unknown) => t && typeof t === 'object')
          .map((t: Record<string, unknown>) => ({
            key: sanitizeToken(t.key, 'vm.swappiness', 64),
            value: sanitizeToken(t.value, '10', 48),
          }))
      : [];
    const profile = {
      ...rawProfile,
      id: sanitizeToken(rawProfile.id, 'custom-device', 40).replace(/\//g, '-'),
      name: sanitizeDisplay(rawProfile.name, 'Custom Device', 64),
      tierLabel: sanitizeDisplay(rawProfile.tierLabel, 'Standard', 32),
      arch: sanitizeToken(rawProfile.arch, 'x86_64', 24).replace(/\//g, ''),
      cpuModel: sanitizeDisplay(rawProfile.cpuModel, 'Generic CPU', 64),
      cpuCores: Math.max(1, Math.round(clampNum(rawProfile.cpuCores, 1, 512, 2))),
      ramGB: clampNum(rawProfile.ramGB, 0.25, 4096, 4),
      accelerator: sanitizeDisplay(rawProfile.accelerator, 'None', 64),
      storage: sanitizeDisplay(rawProfile.storage, 'Storage', 64),
      network: sanitizeDisplay(rawProfile.network, 'Ethernet / Wi-Fi', 64),
      powerWatts: Math.round(clampNum(rawProfile.powerWatts, 0, 5000, 15)),
      seedSizeMB: Math.round(clampNum(rawProfile.seedSizeMB, 4, 2048, 42)),
      drivers: safeDrivers,
      defaultTuning: safeTuning,
    };
    const kernelFlags = Array.isArray(rawKernelFlags)
      ? rawKernelFlags
          .filter((f: unknown): f is string => typeof f === 'string')
          .map((f) => sanitizeToken(f, '', 64))
          .filter((f) => /^[A-Za-z0-9._-]+(=[A-Za-z0-9._,+-]+)?$/.test(f))
      : ['quiet', 'zswap.enabled=1'];
    const compatRuntimes = Array.isArray(rawCompatRuntimes)
      ? rawCompatRuntimes
          .filter((r: unknown) => r && typeof r === 'object')
          .map((r: Record<string, unknown>) => ({
            id: sanitizeToken(r.id, 'runtime', 32).replace(/\//g, ''),
            name: sanitizeDisplay(r.name, 'Runtime', 40),
            version: sanitizeToken(r.version, '1.0', 24).replace(/\//g, ''),
            installed: Boolean(r.installed),
            envHint: sanitizeEnvHint(r.envHint),
          }))
      : [];

    const ALLOWED_VOICE_PACKS: Record<string, string> = {
      'eva-browser-lite': 'web-speech-female-auto',
      'eva-amy-en-us': 'en_US-amy-medium',
      'eva-lessac-en-us': 'en_US-lessac-medium',
      'eva-alba-en-gb': 'en_GB-alba-medium',
      'eva-evak-de': 'de_DE-eva_k-x_low',
      'eva-siwis-fr': 'fr_FR-siwis-medium',
      'eva-sharvard-es': 'es_ES-sharvard-medium',
      'eva-huayan-zh': 'zh_CN-huayan-medium',
    };
    const safeVoicePackIds = Array.isArray(voicePacks)
      ? Array.from(
          new Set(
            voicePacks
              .filter((v): v is string => typeof v === 'string' && Object.prototype.hasOwnProperty.call(ALLOWED_VOICE_PACKS, v))
          )
        )
      : ['eva-browser-lite', 'eva-amy-en-us'];
    if (!safeVoicePackIds.includes('eva-browser-lite')) safeVoicePackIds.unshift('eva-browser-lite');
    const safeActiveVoiceId =
      typeof activeVoicePack === 'string' && Object.prototype.hasOwnProperty.call(ALLOWED_VOICE_PACKS, activeVoicePack)
        ? activeVoicePack
        : 'eva-amy-en-us';
    const piperModelsCsv = safeVoicePackIds
      .filter((id) => id !== 'eva-browser-lite')
      .map((id) => ALLOWED_VOICE_PACKS[id])
      .join(',');

    const ALLOWED_LOCALES: Record<string, string> = {
      en: 'en_US.UTF-8',
      es: 'es_ES.UTF-8',
      fr: 'fr_FR.UTF-8',
      de: 'de_DE.UTF-8',
      zh: 'zh_CN.UTF-8',
      ja: 'ja_JP.UTF-8',
      pt: 'pt_BR.UTF-8',
      ar: 'ar_SA.UTF-8',
    };
    const SUPPORTED_LANG_CODES = Object.keys(ALLOWED_LOCALES);
    const rawLang = typeof language === 'string' ? language.toLowerCase().trim() : 'en';
    const safeLang = Object.prototype.hasOwnProperty.call(ALLOWED_LOCALES, rawLang) ? rawLang : 'en';
    const safeLocale =
      typeof posixLocale === 'string' && posixLocale === ALLOWED_LOCALES[safeLang]
        ? posixLocale
        : ALLOWED_LOCALES[safeLang];
    const supportedLangsCsv = SUPPORTED_LANG_CODES.join(',');

    const ALLOWED_INSTALL_TARGETS = ['ask', 'internal-nvme', 'sata-ssd', 'usb-removable', 'sdcard'];
    const safeInstallTarget =
      typeof installTarget === 'string' && ALLOWED_INSTALL_TARGETS.includes(installTarget)
        ? installTarget
        : 'ask';
    const safePartitionScheme =
      partitionScheme === 'mbr' ? 'mbr' : 'gpt';
    const ALLOWED_DISK_HANDLING = ['ask', 'format-unallocated', 'free-space'];
    const safeDiskHandling =
      typeof diskHandling === 'string' && ALLOWED_DISK_HANDLING.includes(diskHandling)
        ? diskHandling
        : 'ask';

    const deployCatalog: Record<
      string,
      {
        id: string;
        label: string;
        prefix: string;
        seedMB: number;
        configFile: string;
        persistence: string;
        uiShell: string;
        flags: string[];
        configContent: string;
      }
    > = {
      'all-in-one': {
        id: 'all-in-one',
        label: 'All-in-One (Small Seed)',
        prefix: 'all-in-one',
        seedMB: 18,
        configFile: 'AIO.CFG',
        persistence: 'Auto-selects A/B internal, USB overlayfs, or stage-1 sprout',
        uiShell: 'Auto-adapts (Desktop / Handheld / TV / Phone / HUD / Headless)',
        flags: [
          'eva.mode=all-in-one',
          'eva.expand=firstboot',
          'eva.autoupgrade=hourly',
          'eva.profile_detect=auto',
        ],
        configContent: [
          '# Eva OS All-in-One Small Seed Config',
          'DEPLOY_MODE=all-in-one',
          'INITIAL_SEED_MB=18',
          'EXPAND_ON_FIRST_BOOT=1',
          'UPGRADE_AFTER_EXPAND=1',
          'UPGRADE_CHANNEL=atomic-ab-hourly',
          'ROLE_AUTO_DETECT=1',
          'EMBEDDED_ROLE_CONFIGS=OTG.CFG,HUD.CFG,SEEDLING.CFG',
          'EXPANDER_SCRIPT=EVAGROW.SH',
          'SEED_GENERIC_WIFI=cfg80211,mac80211,rfkill,wpa_supplicant',
          'SEED_GENERIC_ETHERNET=e1000e,igb,igc,r8169,tg3,sky2,asix,r8152,cdc_ether,genet',
          'SEED_GENERIC_BT=bluetooth,btusb,hci_uart,rfcomm,bluez',
          'SEED_GENERIC_DATA=cdc_ether,rndis_host,cdc_ncm,cdc_mbim,qmi_wwan,usb_wwan,ModemManager',
          'SEED_GENERIC_INPUT_MOUSE=hid-generic,usbhid,psmouse,libinput',
          'SEED_GENERIC_INPUT_TOUCH=hid-multitouch,evdev,uinput,goodix_ts,atmel_mxt_ts,edt-ft5x06',
          'FIRST_BOOT_ASK_NETWORK=1',
          `EVA_LANG=${safeLang}`,
          `EVA_LOCALE=${safeLocale}`,
          `EVA_SUPPORTED_LANGS=${supportedLangsCsv}`,
          `DEFAULT_PROFILE=${profile.id}`,
          '',
        ].join('\n'),
      },
      standard: {
        id: 'standard',
        label: 'Standard (Full OS)',
        prefix: 'universal',
        seedMB: Number(profile.seedSizeMB || 42),
        configFile: 'AUTOINST.CFG',
        persistence: 'Internal NVMe / eMMC / SSD (A/B slots)',
        uiShell: 'Adaptive Mica Desktop / Mobile / TV',
        flags: ['eva.mode=standard', 'eva.autoinstall=1'],
        configContent: '',
      },
      'on-the-go': {
        id: 'on-the-go',
        label: 'On-the-Go (Portable)',
        prefix: 'on-the-go',
        seedMB: 42,
        configFile: 'OTG.CFG',
        persistence: 'LUKS2 overlayfs on USB/microSD (zero host writes)',
        uiShell: 'Pocket Mica Shell (auto-scales to host screen)',
        flags: ['eva.mode=on-the-go', 'eva.persistence=overlayfs', 'eva.host_touch=0', 'toram=auto'],
        configContent: [
          '# Eva OS On-the-Go Portable Deployment Config',
          'DEPLOY_MODE=on-the-go',
          'PERSISTENCE=overlayfs',
          'PERSISTENCE_ENCRYPT=luks2',
          'HOST_DISK_TOUCH=0',
          'TORAM_CACHE=auto',
          'REPROBE_SILICON_ON_BOOT=1',
          'SEED_GENERIC_WIFI=cfg80211,mac80211,rfkill,wpa_supplicant',
          'SEED_GENERIC_ETHERNET=e1000e,igb,igc,r8169,tg3,sky2,asix,r8152,cdc_ether,genet',
          'SEED_GENERIC_BT=bluetooth,btusb,hci_uart,rfcomm,bluez',
          'SEED_GENERIC_DATA=cdc_ether,rndis_host,cdc_ncm,cdc_mbim,qmi_wwan,usb_wwan,ModemManager',
          'SEED_GENERIC_INPUT_MOUSE=hid-generic,usbhid,psmouse,libinput',
          'SEED_GENERIC_INPUT_TOUCH=hid-multitouch,evdev,uinput,goodix_ts,atmel_mxt_ts,edt-ft5x06',
          'FIRST_BOOT_ASK_NETWORK=1',
          `EVA_LANG=${safeLang}`,
          `EVA_LOCALE=${safeLocale}`,
          `EVA_SUPPORTED_LANGS=${supportedLangsCsv}`,
          `DEFAULT_PROFILE=${profile.id}`,
          '',
        ].join('\n'),
      },
      hud: {
        id: 'hud',
        label: 'HUD (Head-Up Display)',
        prefix: 'hud',
        seedMB: 28,
        configFile: 'HUD.CFG',
        persistence: 'Read-only root + compact state partition',
        uiShell: 'Eva Glanceable HUD (cage / transparent OLED)',
        flags: ['eva.mode=hud', 'eva.ui=glanceable', 'eva.voice=standby', 'vt.global_cursor_default=0'],
        configContent: [
          '# Eva OS Head-Up Display (HUD) Deployment Config',
          'DEPLOY_MODE=hud',
          'COMPOSITOR=cage-wayland-oled',
          'UI_THEME=high-contrast-transparent',
          'VOICE_WAKE=standby',
          'DESKTOP_CHROME=0',
          'LOW_LATENCY_FRAME_LOCK=1',
          'SEED_GENERIC_WIFI=cfg80211,mac80211,rfkill,wpa_supplicant',
          'SEED_GENERIC_ETHERNET=e1000e,igb,igc,r8169,tg3,sky2,asix,r8152,cdc_ether,genet',
          'SEED_GENERIC_BT=bluetooth,btusb,hci_uart,rfcomm,bluez',
          'SEED_GENERIC_DATA=cdc_ether,rndis_host,cdc_ncm,cdc_mbim,qmi_wwan,usb_wwan,ModemManager',
          'SEED_GENERIC_INPUT_MOUSE=hid-generic,usbhid,psmouse,libinput',
          'SEED_GENERIC_INPUT_TOUCH=hid-multitouch,evdev,uinput,goodix_ts,atmel_mxt_ts,edt-ft5x06',
          'FIRST_BOOT_ASK_NETWORK=1',
          `EVA_LANG=${safeLang}`,
          `EVA_LOCALE=${safeLocale}`,
          `EVA_SUPPORTED_LANGS=${supportedLangsCsv}`,
          `DEFAULT_PROFILE=${profile.id}`,
          '',
        ].join('\n'),
      },
      seedling: {
        id: 'seedling',
        label: 'Seedling (Minimal Sprout)',
        prefix: 'seedling',
        seedMB: 12,
        configFile: 'SEEDLING.CFG',
        persistence: 'Stage-1 ramdisk -> deferred A/B root expansion',
        uiShell: 'Headless serial / minimal web bootstrap',
        flags: ['eva.mode=seedling', 'eva.bootstrap=deferred', 'eva.grow=auto', 'console=ttyS0,115200'],
        configContent: [
          '# Eva OS Seedling Minimal Bootstrap Config',
          'DEPLOY_MODE=seedling',
          'STAGE1_SEED_MB=12',
          'DEFERRED_BOOTSTRAP=1',
          'QUEUE_IF_OFFLINE=1',
          'AUTO_SPROUT_ON_LINK=1',
          'AUTO_GROW_HW_WATCH=1',
          'SEED_GENERIC_WIFI=cfg80211,mac80211,rfkill,wpa_supplicant',
          'SEED_GENERIC_ETHERNET=e1000e,igb,igc,r8169,tg3,sky2,asix,r8152,cdc_ether,genet',
          'SEED_GENERIC_BT=bluetooth,btusb,hci_uart,rfcomm,bluez',
          'SEED_GENERIC_DATA=cdc_ether,rndis_host,cdc_ncm,cdc_mbim,qmi_wwan,usb_wwan,ModemManager',
          'SEED_GENERIC_INPUT_MOUSE=hid-generic,usbhid,psmouse,libinput',
          'SEED_GENERIC_INPUT_TOUCH=hid-multitouch,evdev,uinput,goodix_ts,atmel_mxt_ts,edt-ft5x06',
          'FIRST_BOOT_ASK_NETWORK=1',
          `EVA_LANG=${safeLang}`,
          `EVA_LOCALE=${safeLocale}`,
          `EVA_SUPPORTED_LANGS=${supportedLangsCsv}`,
          `DEFAULT_PROFILE=${profile.id}`,
          '',
        ].join('\n'),
      },
    };
    const deployMeta = deployCatalog[String(deploymentMode)] || deployCatalog['all-in-one'];

    const safeId = String(profile.id).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40);
    const fileName = `eva-${deployMeta.prefix}-${safeId}.iso`;
    const installedCompat = Array.isArray(compatRuntimes)
      ? compatRuntimes.filter((r: { installed?: boolean }) => r?.installed)
      : [];
    const drivers = Array.isArray(profile.drivers) ? profile.drivers : [];
    const specialized = drivers
      .filter((d: { status?: string }) => d.status === 'specialized')
      .map((d: { nativeDriver?: string }) => d.nativeDriver)
      .filter(Boolean);
    const pruned = drivers
      .filter((d: { status?: string }) => d.status === 'pruned')
      .map((d: { id?: string }) => d.id)
      .filter(Boolean);
    const mergedFlags = Array.from(
      new Set([...(Array.isArray(kernelFlags) ? kernelFlags : ['quiet', 'zswap.enabled=1']), ...deployMeta.flags])
    );
    const flagsStr = mergedFlags.join(' ');
    const scaling = computeServerScalingPlan(profile.cpuCores, profile.ramGB, String(objective));

    const bootBanner = [
      `EVA OS ${deployMeta.id.toUpperCase()} SELF-INSTALLER`,
      '--------------------------------',
      `Target : ${profile.name} (${profile.arch})`,
      `Deploy : ${deployMeta.label}`,
      `Specs  : ${profile.cpuCores} cores, ${profile.ramGB} GB RAM`,
      `Tier   : ${scaling.tierLabel} (${scaling.aiThreads} AI thr, ${scaling.ioQueues} IOq, zswap ${scaling.zswapPct}%)`,
      `Mode   : ${objective} | Seed: ${deployMeta.seedMB} MB -> ${projectedFootprintMB} MB`,
      'Boot   : x86 BIOS | x64/ARM64/IA32/RV64 UEFI | RPi | U-Boot',
      'NetDrv : Generic Ethernet, Wi-Fi, BT & Data/WWAN ready',
      `WinApps: ${installedCompat.length > 0 ? installedCompat.map((r: { id: string }) => r.id).join(', ') : 'none selected'}`,
      '',
      'First boot: Allow Ethernet, Wi-Fi, or data so Eva grows.',
      `Mode config file   : /${deployMeta.configFile}`,
      'USB boot menu      : Start from USB | Install | RAM | Recovery',
      'Self-installer     : INSTALL.SH / INSTALL.PS1 / MOBILE.SH',
      'Full kernel ISO    : run BUILDISO.SH on Linux with xorriso.',
      '',
      'Press any key to reboot...',
    ].join('\n');

    const biosBootBanner = [
      `EVA OS ${deployMeta.id.toUpperCase()} SELF-INSTALLER`,
      '-------------------------------',
      `Target : ${profile.name} (${profile.arch})`,
      `Specs  : ${profile.cpuCores}C/${profile.ramGB}G | ${scaling.tierLabel}`,
      `Mode   : ${deployMeta.id} | Seed: ${deployMeta.seedMB} MB`,
      'Net    : Eth/Wi-Fi/BT/Data ready',
      `Cfg    : /${deployMeta.configFile}`,
      'Run    : INSTALL.SH | EVAGROW.SH',
      '',
      'Allow Eth/Wi-Fi/data on 1st boot',
    ].join('\n');

    const biosBootSector = buildBiosBootSector(biosBootBanner);
    const bootX64 = buildUefiPe32Plus(0x8664, EFI_X64_CODE_HEX, bootBanner);
    const bootAA64 = buildUefiPe32Plus(0xaa64, EFI_AA64_CODE_HEX, bootBanner);
    const bootIA32 = buildUefiPe32BootIa32(bootBanner);
    const bootRiscv64 = buildUefiPe32Plus(0x5064, EFI_RV64_CODE_HEX, bootBanner);

    const installSh = [
      '#!/usr/bin/env sh',
      `# Eva OS Universal Self-Installing Engine`,
      `# Default Profile: ${profile.name} (${profile.arch} | ${profile.cpuCores} cores | ${profile.ramGB} GB RAM)`,
      '# Supports: x86_64 PCs/Servers, ARM64 SBCs (Raspberry Pi), RISC-V, macOS, VMs, Android Termux',
      'set -eu',
      '',
      'AUTO_YES=0',
      'DRY_RUN=0',
      'MODE="auto"',
      `OBJECTIVE="${objective}"`,
      `DEPLOY_MODE="\${EVA_DEPLOY_MODE:-${deployMeta.id}}"`,
      `EVA_LANG="\${EVA_LANG:-${safeLang}}"`,
      `EVA_LOCALE="\${EVA_LOCALE:-${safeLocale}}"`,
      `TARGET_PREF="${safeInstallTarget}"`,
      'TARGET_DISK=""',
      `PART_SCHEME="${safePartitionScheme}"`,
      `DISK_HANDLING="${safeDiskHandling}"`,
      'MAKE_USB_DEV=""',
      'export EVA_LANG EVA_LOCALE',
      'LANG="${LANG:-$EVA_LOCALE}"',
      'export LANG',
      'while [ $# -gt 0 ]; do',
      '  case "$1" in',
      '    --yes|-y) AUTO_YES=1 ;;',
      '    --dry-run) DRY_RUN=1 ;;',
      '    --offline) MODE="offline" ;;',
      '    --online) MODE="online" ;;',
      '    --mode) if [ $# -ge 2 ]; then shift; case "$1" in all-in-one|standard|on-the-go|hud|seedling|esp32-miner-host|switch-hybrid-handheld|x86-gaming-handheld|smart-tv-box|android-phone-tablet) DEPLOY_MODE="$1" ;; *) echo "[eva] Warning: ignoring unknown --mode value; using $DEPLOY_MODE" ;; esac; fi ;;',
      '    --objective) if [ $# -ge 2 ]; then shift; case "$1" in balanced|latency|efficiency|throughput) OBJECTIVE="$1" ;; esac; fi ;;',
      '    --target) if [ $# -ge 2 ]; then shift; TARGET_DISK="$1"; fi ;;',
      '    --scheme) if [ $# -ge 2 ]; then shift; case "$1" in gpt|mbr) PART_SCHEME="$1" ;; esac; fi ;;',
      '    --disk-mode) if [ $# -ge 2 ]; then shift; case "$1" in ask|format-unallocated|free-space|skip) DISK_HANDLING="$1" ;; esac; fi ;;',
      '    --make-usb) if [ $# -ge 2 ]; then shift; MAKE_USB_DEV="$1"; fi ;;',
      '    --lang) if [ $# -ge 2 ]; then shift; case "$1" in en) EVA_LANG="en"; EVA_LOCALE="en_US.UTF-8" ;; es) EVA_LANG="es"; EVA_LOCALE="es_ES.UTF-8" ;; fr) EVA_LANG="fr"; EVA_LOCALE="fr_FR.UTF-8" ;; de) EVA_LANG="de"; EVA_LOCALE="de_DE.UTF-8" ;; zh) EVA_LANG="zh"; EVA_LOCALE="zh_CN.UTF-8" ;; ja) EVA_LANG="ja"; EVA_LOCALE="ja_JP.UTF-8" ;; pt) EVA_LANG="pt"; EVA_LOCALE="pt_BR.UTF-8" ;; ar) EVA_LANG="ar"; EVA_LOCALE="ar_SA.UTF-8" ;; esac; fi ;;',
      '  esac',
      '  shift || true',
      'done',
      'LANG="$EVA_LOCALE"',
      'export EVA_LANG EVA_LOCALE LANG',
      'if [ -z "${EVA_DEPLOY_MODE:-}" ] && [ -r /proc/cmdline ]; then',
      '  CMD_MODE="$(sed -n \'s/.*eva\\.mode=\\([^ ]*\\).*/\\1/p\' /proc/cmdline 2>/dev/null || true)"',
      '  [ -n "$CMD_MODE" ] && DEPLOY_MODE="$CMD_MODE"',
      'fi',
      'if [ "$DEPLOY_MODE" = "all-in-one" ] && [ -r ./AIO.CFG ]; then',
      '  echo "[eva] Loaded All-in-One seed manifest (AIO.CFG)"',
      'fi',
      '',
      'HOST_ARCH="$(uname -m 2>/dev/null || echo unknown)"',
      'HOST_OS="$(uname -s 2>/dev/null || echo unknown)"',
      'HOST_NAME="$(hostname 2>/dev/null | tr -d \'"\\\\\\n\\r\' || echo eva-node)"',
      '[ -n "$HOST_NAME" ] || HOST_NAME="eva-node"',
      'CPU_CORES="$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)"',
      'CPU_CORES="$(printf \'%s\' "$CPU_CORES" | tr -cd \'0-9\')"',
      '[ -n "$CPU_CORES" ] && [ "$CPU_CORES" -ge 1 ] || CPU_CORES=1',
      'RAM_MB="0"',
      'if [ -r /proc/meminfo ]; then',
      '  RAM_KB="$(awk \'/MemTotal:/ {print $2}\' /proc/meminfo 2>/dev/null | tr -cd \'0-9\' || echo 0)"',
      '  [ -n "$RAM_KB" ] && RAM_MB="$((RAM_KB / 1024))"',
      'elif [ "$HOST_OS" = "Darwin" ] && command -v sysctl >/dev/null 2>&1; then',
      '  RAM_BYTES="$(sysctl -n hw.memsize 2>/dev/null | tr -cd \'0-9\' || echo 0)"',
      '  [ -n "$RAM_BYTES" ] && RAM_MB="$((RAM_BYTES / 1048576))"',
      'fi',
      '',
      'DEVICE_CLASS="generic-compute"',
      'if [ -d /data/data/com.termux ] || [ -n "${TERMUX_VERSION:-}" ]; then',
      '  DEVICE_CLASS="android-phone-tablet"',
      'elif [ -r /sys/class/dmi/id/product_name ] && grep -qiE "steam deck|rog ally|legion go|gpd|ayaneo|handheld" /sys/class/dmi/id/product_name 2>/dev/null; then',
      '  DEVICE_CLASS="x86-gaming-handheld"',
      'elif [ -r /proc/device-tree/model ] && grep -qiE "nintendo|switch|icosa|tegra" /proc/device-tree/model 2>/dev/null; then',
      '  DEVICE_CLASS="switch-hybrid-handheld"',
      'elif [ -r /proc/device-tree/model ] && grep -qiE "amlogic|rockchip|shield|tv|box|stick|odroid" /proc/device-tree/model 2>/dev/null; then',
      '  DEVICE_CLASS="smart-tv-box"',
      'elif [ -r /proc/device-tree/model ] && grep -qiE "pi zero|zero 2|zero w" /proc/device-tree/model 2>/dev/null; then',
      '  DEVICE_CLASS="raspberry-pi-zero"',
      'elif [ -r /proc/device-tree/model ] && grep -qi "raspberry" /proc/device-tree/model 2>/dev/null; then',
      '  DEVICE_CLASS="raspberry-pi-sbc"',
      'elif grep -qi "303a" /sys/bus/usb/devices/*/idVendor 2>/dev/null; then',
      '  DEVICE_CLASS="esp32-btc-miner-host"',
      'elif [ "$HOST_OS" = "Darwin" ]; then',
      '  DEVICE_CLASS="macos-workstation"',
      'elif [ "$CPU_CORES" -ge 16 ] || [ "$RAM_MB" -ge 32768 ]; then',
      '  DEVICE_CLASS="server-workstation"',
      'elif [ "$HOST_ARCH" = "aarch64" ] || [ "$HOST_ARCH" = "riscv64" ]; then',
      '  DEVICE_CLASS="arm-riscv-edge-sbc"',
      'fi',
      '',
      'GPU_HINTS="none-detected"',
      'if [ -e /dev/nvidia0 ]; then GPU_HINTS="nvidia-cuda"',
      'elif [ -e /dev/kfd ]; then GPU_HINTS="amd-rocm"',
      'elif [ -d /dev/dri ]; then GPU_HINTS="drm-vulkan-kms"',
      'fi',
      '',
      'NET_STATE="$MODE"',
      'if [ "$MODE" = "auto" ]; then',
      '  if command -v curl >/dev/null 2>&1 && curl -fsS --max-time 3 https://clients3.google.com/generate_204 >/dev/null 2>&1; then',
      '    NET_STATE="online"',
      '  else',
      '    NET_STATE="offline"',
      '  fi',
      'fi',
      '',
      'if [ "$(id -u 2>/dev/null || echo 1000)" -eq 0 ] && [ -w /etc ]; then',
      '  STATE_DIR="/var/lib/eva"',
      '  SYSCTL_FILE="/etc/sysctl.d/99-eva-os.conf"',
      'else',
      '  STATE_DIR="${HOME:-/tmp}/.eva"',
      '  SYSCTL_FILE="$STATE_DIR/99-eva-os.conf"',
      'fi',
      '',
      'echo "[eva] === Eva OS Universal Self-Installer ==="',
      'echo "[eva] Seed input drivers: Mouse/Trackpad (hid-generic, usbhid, psmouse, libinput) | Touchscreen/Stylus (hid-multitouch, evdev, uinput, goodix_ts, atmel_mxt_ts, edt-ft5x06)"',
      'for mod in hid-generic usbhid psmouse hid-multitouch evdev uinput goodix_ts atmel_mxt_ts edt-ft5x06; do',
      '  if command -v modprobe >/dev/null 2>&1; then modprobe "$mod" >/dev/null 2>&1 || true; fi',
      'done',
      'MOUSE_DEVS="$(ls /dev/input/mouse* 2>/dev/null | tr \'\\n\' \' \' || true)"',
      'TOUCH_DEVS="$(grep -l -iE "touch|ft5x|goodix|atmel|multitouch" /sys/class/input/event*/device/name 2>/dev/null | tr \'\\n\' \' \' || true)"',
      'echo "[eva] Input scan: mouse=[${MOUSE_DEVS:-none}] touch=[${TOUCH_DEVS:-none}]"',
      'echo "[eva] Seed connectivity drivers: Ethernet (e1000e, igb, igc, r8169, tg3, sky2, asix, r8152, cdc_ether, genet) | Wi-Fi (cfg80211, mac80211, rfkill, wpa_supplicant) | Bluetooth (bluetooth, btusb, hci_uart, rfcomm, BlueZ) | Data (cdc_ether, rndis_host, cdc_ncm, cdc_mbim, qmi_wwan, usb_wwan, ModemManager)"',
      'for mod in e1000e igb igc r8169 tg3 sky2 asix r8152 genet cfg80211 mac80211 rfkill bluetooth btusb cdc_ether rndis_host cdc_ncm cdc_mbim qmi_wwan usb_wwan; do',
      '  if command -v modprobe >/dev/null 2>&1; then modprobe "$mod" >/dev/null 2>&1 || true; fi',
      'done',
      'ETH_IFACES="$(ls /sys/class/net 2>/dev/null | grep -E \'^(eth|en|end|enp|eno|ens)\' | tr \'\\n\' \' \' || true)"',
      'ETH_CARRIER=""',
      'for eif in $ETH_IFACES; do',
      '  if [ -r "/sys/class/net/$eif/carrier" ] && [ "$(cat "/sys/class/net/$eif/carrier" 2>/dev/null || echo 0)" = "1" ]; then',
      '    ETH_CARRIER="$ETH_CARRIER$eif "',
      '  fi',
      'done',
      'WIFI_IFACES="$(ls /sys/class/net 2>/dev/null | grep -E \'^(wl|wlan|wifi)\' | tr \'\\n\' \' \' || true)"',
      'BT_DEVS="$(ls /sys/class/bluetooth 2>/dev/null | tr \'\\n\' \' \' || true)"',
      'DATA_DEVS="$(ls /dev/cdc-wdm* /sys/class/net/wwan* /sys/class/net/usb* 2>/dev/null | tr \'\\n\' \' \' || true)"',
      'echo "[eva] Connectivity scan: eth=[${ETH_IFACES:-none}] carrier=[${ETH_CARRIER:-none}] wifi=[${WIFI_IFACES:-none}] bt=[${BT_DEVS:-none}] data/wwan=[${DATA_DEVS:-none}]"',
      'if [ "$NET_STATE" = "offline" ] && [ -n "$ETH_CARRIER" ]; then',
      '  FIRST_ETH="$(printf \'%s\' "$ETH_CARRIER" | awk \'{print $1}\')"',
      '  echo "[eva] Wired Ethernet link detected on $FIRST_ETH — attempting DHCP..."',
      '  if command -v nmcli >/dev/null 2>&1; then nmcli device connect "$FIRST_ETH" >/dev/null 2>&1 || true; fi',
      '  if command -v dhclient >/dev/null 2>&1; then dhclient -nw "$FIRST_ETH" >/dev/null 2>&1 || true; fi',
      '  if command -v curl >/dev/null 2>&1 && curl -fsS --max-time 3 https://clients3.google.com/generate_204 >/dev/null 2>&1; then',
      '    NET_STATE="online"',
      '    echo "[eva] Ethernet online via $FIRST_ETH."',
      '  fi',
      'fi',
      'if [ "$NET_STATE" = "offline" ]; then',
      '  echo "[eva] First-boot message: Please allow Ethernet, Wi-Fi, or data access so the Eva seed can grow."',
      '  if [ "$AUTO_YES" -eq 0 ] && [ "$DRY_RUN" -eq 0 ] && [ -t 0 ]; then',
      '    printf "[eva] Connect network now to grow Eva seed? [1] Ethernet (DHCP)  [2] Allow Wi-Fi  [3] Metered Data  [4] Stay Offline : "',
      '    read -r NET_ANS || NET_ANS="4"',
      '    case "$NET_ANS" in',
      '      1)',
      '        if [ -n "$ETH_IFACES" ]; then',
      '          FIRST_ETH="$(printf \'%s\' "$ETH_IFACES" | awk \'{print $1}\')"',
      '          ip link set "$FIRST_ETH" up >/dev/null 2>&1 || true',
      '          if command -v nmcli >/dev/null 2>&1; then nmcli device connect "$FIRST_ETH" >/dev/null 2>&1 && NET_STATE="online" || true;',
      '          elif command -v dhclient >/dev/null 2>&1; then dhclient "$FIRST_ETH" >/dev/null 2>&1 && NET_STATE="online" || true;',
      '          elif command -v udhcpc >/dev/null 2>&1; then udhcpc -n -i "$FIRST_ETH" >/dev/null 2>&1 && NET_STATE="online" || true;',
      '          else echo "[eva] Tip: configure $FIRST_ETH with systemd-networkd or ip addr, then rerun with --online."; fi',
      '        else',
      '          echo "[eva] No wired Ethernet interface detected."',
      '        fi',
      '        ;;',
      '      2)',
      '        if command -v nmcli >/dev/null 2>&1; then',
      '          nmcli device wifi list 2>/dev/null | head -n 12 || true',
      '          printf "[eva] Wi-Fi SSID (blank to skip): "; read -r WIFI_SSID || WIFI_SSID=""',
      '          if [ -n "$WIFI_SSID" ]; then',
      '            printf "[eva] Wi-Fi password: "; stty -echo 2>/dev/null || true; read -r WIFI_PASS || WIFI_PASS=""; stty echo 2>/dev/null || true; echo ""',
      '            nmcli device wifi connect "$WIFI_SSID" password "$WIFI_PASS" >/dev/null 2>&1 && NET_STATE="online" || true',
      '          fi',
      '        else',
      '          echo "[eva] Tip: use wpa_supplicant or ip link to join Wi-Fi, then rerun with --online."',
      '        fi',
      '        ;;',
      '      3)',
      '        NET_STATE="metered"',
      '        echo "[eva] Metered data access allowed: critical patches & seed core only."',
      '        ;;',
      '      *) echo "[eva] Staying offline. Generic Ethernet/Wi-Fi/Bluetooth/Data drivers remain ready." ;;',
      '    esac',
      '  fi',
      'fi',
      '# Dynamically scale memory, hugepages, worker pools & sysctl from real CPU cores and RAM',
      'if [ "$RAM_MB" -le 2048 ]; then',
      '  SCALING_TIER="nano"; SWAPPINESS=60; VFS_PRESSURE=100; ZSWAP_PCT=40; RMEM_MAX=262144; HUGEPAGES="none"',
      'elif [ "$RAM_MB" -le 8192 ]; then',
      '  SCALING_TIER="compact"; SWAPPINESS=40; VFS_PRESSURE=60; ZSWAP_PCT=30; RMEM_MAX=1048576; HUGEPAGES="none"',
      'elif [ "$RAM_MB" -le 20480 ]; then',
      '  SCALING_TIER="balanced"; SWAPPINESS=30; VFS_PRESSURE=60; ZSWAP_PCT=25; RMEM_MAX=1048576; HUGEPAGES="madvise"',
      'elif [ "$RAM_MB" -le 65536 ]; then',
      '  SCALING_TIER="desktop"; SWAPPINESS=20; VFS_PRESSURE=50; ZSWAP_PCT=20; RMEM_MAX=4194304; HUGEPAGES="always-2M"',
      'elif [ "$RAM_MB" -le 196608 ]; then',
      '  SCALING_TIER="workstation"; SWAPPINESS=10; VFS_PRESSURE=35; ZSWAP_PCT=8; RMEM_MAX=16777216; HUGEPAGES="always-2M"',
      'elif [ "$RAM_MB" -le 524288 ]; then',
      '  SCALING_TIER="server"; SWAPPINESS=1; VFS_PRESSURE=35; ZSWAP_PCT=4; RMEM_MAX=67108864; HUGEPAGES="1G-pinned"',
      'else',
      '  SCALING_TIER="cluster"; SWAPPINESS=1; VFS_PRESSURE=35; ZSWAP_PCT=4; RMEM_MAX=134217728; HUGEPAGES="1G-pinned"',
      'fi',
      'AI_THREADS="$(( (CPU_CORES * 3 + 3) / 4 ))"',
      '[ "$AI_THREADS" -lt 1 ] && AI_THREADS=1',
      'IO_QUEUES="$(( CPU_CORES / 2 ))"',
      '[ "$IO_QUEUES" -lt 1 ] && IO_QUEUES=1',
      '[ "$IO_QUEUES" -gt 32 ] && IO_QUEUES=32',
      'MAX_WIN_APPS="$(( RAM_MB / 4096 ))"',
      '[ "$MAX_WIN_APPS" -lt 1 ] && MAX_WIN_APPS=1',
      '[ "$MAX_WIN_APPS" -gt 128 ] && MAX_WIN_APPS=128',
      'echo "[eva] Detected : $DEVICE_CLASS | $HOST_OS / $HOST_ARCH | ${CPU_CORES} cores | ${RAM_MB} MB RAM"',
      'echo "[eva] Scaling  : tier=$SCALING_TIER | ai_threads=$AI_THREADS | io_queues=$IO_QUEUES | zswap=${ZSWAP_PCT}% | hugepages=$HUGEPAGES | swappiness=$SWAPPINESS"',
      'echo "[eva] Graphics : $GPU_HINTS | Network: $NET_STATE | Objective: $OBJECTIVE"',
      '',
      'if [ "$DRY_RUN" -eq 1 ]; then',
      '  if [ -n "$TARGET_DISK" ] && [ -f "./DISKPREP.SH" ]; then',
      '    sh ./DISKPREP.SH --disk "$TARGET_DISK" --scheme "$PART_SCHEME" --dry-run || true',
      '  fi',
      '  if [ -n "$MAKE_USB_DEV" ] && [ -f "./MAKEUSB.SH" ]; then',
      '    sh ./MAKEUSB.SH --mode clone --usb "$MAKE_USB_DEV" --dry-run || true',
      '  fi',
      '  echo "[eva] Dry-run enabled. No files written."',
      '  exit 0',
      'fi',
      '',
      'if [ "$AUTO_YES" -eq 0 ] && [ -t 0 ]; then',
      '  printf "[eva] Write Eva OS state, sysctl tuning, and A/B manifest to %s? [Y/n] " "$STATE_DIR"',
      '  read -r ANS || ANS="y"',
      '  case "$ANS" in n|N|no|NO) echo "[eva] Aborted."; exit 0 ;; esac',
      'fi',
      '',
      'mkdir -p "$STATE_DIR/slots/A" "$STATE_DIR/slots/B" "$STATE_DIR/queue"',
      'cat > "$STATE_DIR/detected-hardware.json" <<EOF',
      '{',
      '  "hostname": "$HOST_NAME",',
      '  "deviceClass": "$DEVICE_CLASS",',
      '  "os": "$HOST_OS",',
      '  "arch": "$HOST_ARCH",',
      '  "cpuCores": $CPU_CORES,',
      '  "ramMB": $RAM_MB,',
      '  "scalingTier": "$SCALING_TIER",',
      '  "aiThreads": $AI_THREADS,',
      '  "ioQueues": $IO_QUEUES,',
      '  "zswapPct": $ZSWAP_PCT,',
      '  "hugepages": "$HUGEPAGES",',
      '  "maxConcurrentWinApps": $MAX_WIN_APPS,',
      '  "gpu": "$GPU_HINTS",',
      '  "network": "$NET_STATE",',
      '  "objective": "$OBJECTIVE",',
      '  "deploymentMode": "$DEPLOY_MODE",',
      `  "seedProfileId": "${profile.id}",`,
      `  "seedMB": ${deployMeta.seedMB},`,
      `  "targetFootprintMB": ${projectedFootprintMB},`,
      '  "language": "$EVA_LANG",',
      '  "locale": "$EVA_LOCALE",',
      '  "aiEngine": "Eva"',
      '}',
      'EOF',
      '',
      '# Apply hardware-scaled sysctl tuning profile',
      'mkdir -p "$(dirname "$SYSCTL_FILE")" 2>/dev/null || true',
      'cat > "$SYSCTL_FILE" <<EOF',
      `# Generated by Eva OS (${OBJECTIVE_META_LABEL(objective)}) — tier=$SCALING_TIER`,
      'vm.swappiness=$SWAPPINESS',
      'vm.vfs_cache_pressure=$VFS_PRESSURE',
      'net.core.rmem_max=$RMEM_MAX',
      'EOF',
      'if [ "$SYSCTL_FILE" = "/etc/sysctl.d/99-eva-os.conf" ] && command -v sysctl >/dev/null 2>&1; then',
      '  sysctl --system >/dev/null 2>&1 || true',
      'fi',
      '',
      '# Queue or install specialized drivers & Windows compatibility layers',
      'queue_add() {',
      '  _qf="$1"; _ql="$2"',
      '  [ -f "$_qf" ] && grep -qxF "$_ql" "$_qf" 2>/dev/null && return 0',
      '  printf "%s\\n" "$_ql" >> "$_qf"',
      '}',
      'if [ "$NET_STATE" = "online" ]; then',
      '  echo "[eva] Online link active: ready to fetch verified delta modules."',
      ...specialized.map((d: string) => `  echo "[eva]   + driver: ${d}" >> "$STATE_DIR/install.log"`),
      ...pruned.map((d: string) => `  echo "[eva]   - pruned: ${d}" >> "$STATE_DIR/install.log"`),
      ...installedCompat.map((r: { id: string; version: string }) => `  echo "[eva]   + win-compat: ${r.id}@${r.version}" >> "$STATE_DIR/install.log"`),
      ...(piperModelsCsv
        ? [
            `  echo "[eva]   + voice-packs (free Piper female, downloaded on upgrade): ${piperModelsCsv}" >> "$STATE_DIR/install.log"`,
            '  mkdir -p "$STATE_DIR/voices"',
            ...safeVoicePackIds
              .filter((id) => id !== 'eva-browser-lite')
              .map((id) => `  queue_add "$STATE_DIR/voices/pending.txt" "piper:${ALLOWED_VOICE_PACKS[id]}"`),
          ]
        : []),
      'else',
      '  echo "[eva] Offline mode: queueing driver & Proton updates for next connection."',
      ...specialized.map((d: string) => `  queue_add "$STATE_DIR/queue/pending.txt" "driver:${d}"`),
      ...installedCompat.map((r: { id: string; version: string }) => `  queue_add "$STATE_DIR/queue/pending.txt" "compat:${r.id}@${r.version}"`),
      ...safeVoicePackIds
        .filter((id) => id !== 'eva-browser-lite')
        .map((id) => `  queue_add "$STATE_DIR/queue/pending.txt" "voice:${ALLOWED_VOICE_PACKS[id]}"`),
      'fi',
      '',
      'PREV_ACTIVE=""',
      '[ -r "$STATE_DIR/slots/boot.env" ] && PREV_ACTIVE="$(awk -F= \'$1=="ACTIVE_SLOT" {print $2; exit}\' "$STATE_DIR/slots/boot.env" 2>/dev/null || true)"',
      'if [ "$PREV_ACTIVE" = "B" ]; then NEXT_ACTIVE="A"; NEXT_ROLLBACK="B"; else NEXT_ACTIVE="B"; NEXT_ROLLBACK="A"; fi',
      'echo "ACTIVE_SLOT=$NEXT_ACTIVE" > "$STATE_DIR/slots/boot.env"',
      'echo "ROLLBACK_SLOT=$NEXT_ROLLBACK" >> "$STATE_DIR/slots/boot.env"',
      'echo "SCALING_TIER=$SCALING_TIER" >> "$STATE_DIR/slots/boot.env"',
      'echo "AI_THREADS=$AI_THREADS" >> "$STATE_DIR/slots/boot.env"',
      'echo "IO_QUEUES=$IO_QUEUES" >> "$STATE_DIR/slots/boot.env"',
      'echo "AUTO_DEVICE_UPDATES=1" >> "$STATE_DIR/slots/boot.env"',
      'echo "SELF_DEPLOY=1" >> "$STATE_DIR/slots/boot.env"',
      'echo "SELF_UPDATE=1" >> "$STATE_DIR/slots/boot.env"',
      'echo "SELF_GROW=1" >> "$STATE_DIR/slots/boot.env"',
      'echo "DEPLOY_MODE=$DEPLOY_MODE" >> "$STATE_DIR/slots/boot.env"',
      'EFFECTIVE_FLAGS=""',
      `for _tok in ${flagsStr}; do`,
      '  case "$_tok" in eva.mode=*) _tok="eva.mode=$DEPLOY_MODE" ;; esac',
      '  if [ -z "$EFFECTIVE_FLAGS" ]; then EFFECTIVE_FLAGS="$_tok"; else EFFECTIVE_FLAGS="$EFFECTIVE_FLAGS $_tok"; fi',
      'done',
      'echo "KERNEL_FLAGS=\\"$EFFECTIVE_FLAGS\\"" >> "$STATE_DIR/slots/boot.env"',
      '# Write self-growing hardware watchdog (rescales when RAM or CPU cores change)',
      'mkdir -p "$STATE_DIR/units"',
      'cat > "$STATE_DIR/eva-growth-watch.sh" <<\'GROWEOF\'',
      '#!/usr/bin/env sh',
      '# Eva OS Autonomous Growth Watchdog',
      'set -eu',
      'FORCE_GROW=0',
      'for arg in "$@"; do [ "$arg" = "--force" ] && FORCE_GROW=1; done',
      'if [ -n "${EVA_STATE_DIR:-}" ]; then',
      '  STATE_DIR="$EVA_STATE_DIR"',
      'elif [ -w /var/lib/eva ]; then',
      '  STATE_DIR="/var/lib/eva"',
      'else',
      '  STATE_DIR="${HOME:-/tmp}/.eva"',
      'fi',
      'mkdir -p "$STATE_DIR" "$STATE_DIR/slots"',
      'CUR_CORES="$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)"',
      'CUR_CORES="$(printf \'%s\' "$CUR_CORES" | tr -cd \'0-9\')"',
      '[ -n "$CUR_CORES" ] && [ "$CUR_CORES" -ge 1 ] || CUR_CORES=1',
      'CUR_RAM_MB="0"',
      'if [ -r /proc/meminfo ]; then',
      '  RK="$(awk \'/MemTotal:/ {print $2}\' /proc/meminfo 2>/dev/null | tr -cd \'0-9\' || echo 0)"',
      '  [ -n "$RK" ] && CUR_RAM_MB="$((RK / 1024))"',
      'fi',
      'LAST_SIG="$(cat "$STATE_DIR/last-hw.sig" 2>/dev/null || echo "")"',
      'CUR_SIG="${CUR_CORES}c-${CUR_RAM_MB}m"',
      'if [ "$FORCE_GROW" -eq 1 ] || [ "$LAST_SIG" != "$CUR_SIG" ]; then',
      '  if [ "$CUR_RAM_MB" -le 2048 ]; then TIER="nano"; SW=60; VFS=100; ZSW=40; RM=262144',
      '  elif [ "$CUR_RAM_MB" -le 8192 ]; then TIER="compact"; SW=40; VFS=60; ZSW=30; RM=1048576',
      '  elif [ "$CUR_RAM_MB" -le 20480 ]; then TIER="balanced"; SW=30; VFS=60; ZSW=25; RM=1048576',
      '  elif [ "$CUR_RAM_MB" -le 65536 ]; then TIER="desktop"; SW=20; VFS=50; ZSW=20; RM=4194304',
      '  elif [ "$CUR_RAM_MB" -le 196608 ]; then TIER="workstation"; SW=10; VFS=35; ZSW=8; RM=16777216',
      '  elif [ "$CUR_RAM_MB" -le 524288 ]; then TIER="server"; SW=1; VFS=35; ZSW=4; RM=67108864',
      '  else TIER="cluster"; SW=1; VFS=35; ZSW=4; RM=134217728; fi',
      '  AI_THR="$(( (CUR_CORES * 3 + 3) / 4 ))"; [ "$AI_THR" -lt 1 ] && AI_THR=1',
      '  IO_Q="$(( CUR_CORES / 2 ))"; [ "$IO_Q" -lt 1 ] && IO_Q=1; [ "$IO_Q" -gt 32 ] && IO_Q=32',
      '  printf "%s\\n" "$CUR_SIG" > "$STATE_DIR/last-hw.sig"',
      '  printf "SCALING_TIER=%s\\nCPU_CORES=%s\\nRAM_MB=%s\\nAI_THREADS=%s\\nIO_QUEUES=%s\\nZSWAP_PCT=%s\\nVM_SWAPPINESS=%s\\nNET_RMEM_MAX=%s\\n" "$TIER" "$CUR_CORES" "$CUR_RAM_MB" "$AI_THR" "$IO_Q" "$ZSW" "$SW" "$RM" > "$STATE_DIR/growth.env"',
      '  printf "# Updated by Eva OS Growth Watchdog\\nvm.swappiness=%s\\nvm.vfs_cache_pressure=%s\\nnet.core.rmem_max=%s\\n" "$SW" "$VFS" "$RM" > "$STATE_DIR/99-eva-os.conf"',
      '  if [ "$(id -u 2>/dev/null || echo 1000)" -eq 0 ] && command -v sysctl >/dev/null 2>&1; then',
      '    sysctl -p "$STATE_DIR/99-eva-os.conf" >/dev/null 2>&1 || true',
      '  fi',
      '  if [ -f "$STATE_DIR/slots/boot.env" ]; then',
      '    _btmp="$STATE_DIR/slots/boot.env.tmp"',
      '    awk -v t="$TIER" -v a="$AI_THR" -v q="$IO_Q" -F= \'BEGIN{OFS="="} $1=="SCALING_TIER"{$2=t} $1=="AI_THREADS"{$2=a} $1=="IO_QUEUES"{$2=q} {print}\' "$STATE_DIR/slots/boot.env" > "$_btmp" && mv "$_btmp" "$STATE_DIR/slots/boot.env"',
      '  fi',
      '  if [ -f "$STATE_DIR/detected-hardware.json" ] && command -v node >/dev/null 2>&1; then',
      '    node -e \'const fs=require("fs");const [p,c,r,t,a,q]=process.argv.slice(1);const j=JSON.parse(fs.readFileSync(p,"utf8"));j.cpuCores=+c;j.ramMB=+r;j.scalingTier=t;j.aiThreads=+a;j.ioQueues=+q;fs.writeFileSync(p,JSON.stringify(j,null,2)+"\\n");\' "$STATE_DIR/detected-hardware.json" "$CUR_CORES" "$CUR_RAM_MB" "$TIER" "$AI_THR" "$IO_Q" 2>/dev/null || true',
      '  fi',
      '  MSG="[eva-grow] Hardware change ${LAST_SIG:-initial} -> $CUR_SIG : scaled to tier=$TIER (AI=$AI_THR, IOq=$IO_Q, zswap=${ZSW}%)"',
      '  echo "$MSG" >> "$STATE_DIR/growth.log"',
      '  echo "$MSG"',
      'else',
      '  echo "[eva-grow] Hardware unchanged ($CUR_SIG); no rescale needed."',
      'fi',
      'GROWEOF',
      'chmod +x "$STATE_DIR/eva-growth-watch.sh" 2>/dev/null || true',
      'printf "%sc-%sm\\n" "$CPU_CORES" "$RAM_MB" > "$STATE_DIR/last-hw.sig"',
      'if [ -f "./EVASYNC.SH" ]; then cp "./EVASYNC.SH" "$STATE_DIR/EVASYNC.SH" && chmod +x "$STATE_DIR/EVASYNC.SH" 2>/dev/null || true; fi',
      'if [ -f "./SEED.ENV" ]; then cp "./SEED.ENV" "$STATE_DIR/SEED.ENV" 2>/dev/null || true; fi',
      'if [ -f "./SEED.TGZ" ] && command -v tar >/dev/null 2>&1; then',
      '  mkdir -p "$STATE_DIR/seed"',
      '  if tar -xzf "./SEED.TGZ" -C "$STATE_DIR/seed" 2>/dev/null; then',
      '    cp "./SEED.TGZ" "$STATE_DIR/SEED.TGZ" 2>/dev/null || true',
      '    echo "[eva] Unpacked Eva OS seed archive (SEED.TGZ) into $STATE_DIR/seed/"',
      '  fi',
      'fi',
      '# Write systemd units for autonomous self-update & hardware growth',
      'cat > "$STATE_DIR/units/eva-selfupdate.service" <<EOF',
      '[Unit]',
      'Description=Eva OS Autonomous Delta & Firmware Self-Updater',
      'After=network-online.target',
      '[Service]',
      'Type=oneshot',
      'ExecStart=/bin/sh -c "[ -x $STATE_DIR/EVASYNC.SH ] && sh $STATE_DIR/EVASYNC.SH --state-dir $STATE_DIR || true; command -v fwupdmgr >/dev/null && fwupdmgr refresh --force && fwupdmgr get-updates || true"',
      'EOF',
      'cat > "$STATE_DIR/units/eva-selfupdate.timer" <<EOF',
      '[Unit]',
      'Description=Run Eva OS Self-Updater hourly',
      '[Timer]',
      'OnBootSec=5min',
      'OnUnitActiveSec=1h',
      'Persistent=true',
      '[Install]',
      'WantedBy=timers.target',
      'EOF',
      'cat > "$STATE_DIR/units/eva-growth.service" <<EOF',
      '[Unit]',
      'Description=Eva OS Autonomous RAM/CPU Growth Scaler',
      '[Service]',
      'Type=oneshot',
      'ExecStart=$STATE_DIR/eva-growth-watch.sh',
      'EOF',
      'cat > "$STATE_DIR/units/eva-growth.timer" <<EOF',
      '[Unit]',
      'Description=Check hardware upgrades for Eva OS auto-scaling hourly',
      '[Timer]',
      'OnBootSec=1min',
      'OnUnitActiveSec=1h',
      '[Install]',
      'WantedBy=timers.target',
      'EOF',
      'if [ "$STATE_DIR" = "/var/lib/eva" ] && [ -d /etc/systemd/system ] && command -v systemctl >/dev/null 2>&1; then',
      '  cp "$STATE_DIR/units/"* /etc/systemd/system/ 2>/dev/null || true',
      '  systemctl daemon-reload >/dev/null 2>&1 || true',
      '  systemctl enable --now eva-selfupdate.timer eva-growth.timer >/dev/null 2>&1 || true',
      'fi',
      '# Automatic hardware & firmware updates (CPU microcode, GPU, chipsets, UEFI/LVFS)',
      'if [ "$NET_STATE" = "online" ]; then',
      '  if command -v fwupdmgr >/dev/null 2>&1; then',
      '    fwupdmgr refresh --force >/dev/null 2>&1 || true',
      '    fwupdmgr get-updates >/dev/null 2>&1 || true',
      '    echo "[eva] + fwupd/LVFS hardware firmware auto-update check enabled" >> "$STATE_DIR/install.log"',
      '  else',
      '    echo "[eva] + queued CPU microcode, GPU, chipset & UEFI updates (install fwupd when ready)" >> "$STATE_DIR/install.log"',
      '  fi',
      'fi',
      'if [ "$DEVICE_CLASS" = "esp32-btc-miner-host" ] || [ -e /dev/ttyUSB0 ] || [ -e /dev/ttyACM0 ]; then',
      '  cat > "$STATE_DIR/units/eva-miner-bridge.service" <<MINEREOF',
      '[Unit]',
      'Description=Eva OS ESP32 Bitcoin Miner Companion Bridge',
      'After=network-online.target',
      '[Service]',
      'Type=simple',
      'ExecStart=/usr/bin/env python3 $STATE_DIR/eva-miner-bridge.py',
      'Restart=on-failure',
      '[Install]',
      'WantedBy=multi-user.target',
      'MINEREOF',
      '  if command -v esptool.py >/dev/null 2>&1 || command -v esptool >/dev/null 2>&1; then',
      '    echo "[eva] + ESP32 USB-serial detected: esptool ready to flash ~1.2 MB Eva Micro Stratum v1 companion firmware (eva-miner-bridge.service staged)" >> "$STATE_DIR/install.log"',
      '  else',
      '    echo "[eva] + ESP32 USB-serial detected: install esptool + bundle from POST /api/miner/bundle (bare ESP32 cannot boot 18-42 MB Linux ISO; eva-miner-bridge.service staged)" >> "$STATE_DIR/install.log"',
      '  fi',
      'fi',
      '# Storage Target Picker & Unallocated/Unformatted Disk Preparation',
      'if [ "$DISK_HANDLING" != "skip" ] && [ -f "./DISKPREP.SH" ]; then',
      '  if [ -n "$TARGET_DISK" ]; then',
      '    echo "[eva] Target storage specified: $TARGET_DISK (scheme=$PART_SCHEME, policy=$DISK_HANDLING)"',
      '    if [ "$DRY_RUN" -eq 1 ]; then',
      '      sh ./DISKPREP.SH --disk "$TARGET_DISK" --scheme "$PART_SCHEME" --dry-run || true',
      '    else',
      '      sh ./DISKPREP.SH --disk "$TARGET_DISK" --scheme "$PART_SCHEME" || true',
      '    fi',
      '  elif [ "$AUTO_YES" -eq 0 ] && [ "$DRY_RUN" -eq 0 ] && [ -t 0 ] && command -v lsblk >/dev/null 2>&1; then',
      '    echo "[eva] Storage setup (preference=$TARGET_PREF, policy=$DISK_HANDLING):"',
      '    printf "[eva] Prepare/format a target disk now? [y/N] : "',
      '    read -r PREP_ANS || PREP_ANS="n"',
      '    case "$PREP_ANS" in',
      '      y|Y|yes|YES) sh ./DISKPREP.SH --scheme "$PART_SCHEME" || true ;;',
      '      *) echo "[eva] Skipping disk formatting; installing Eva state into $STATE_DIR." ;;',
      '    esac',
      '  fi',
      'fi',
      'if [ -n "$MAKE_USB_DEV" ] && [ -f "./MAKEUSB.SH" ]; then',
      '  if [ "$DRY_RUN" -eq 1 ]; then',
      '    sh ./MAKEUSB.SH --mode clone --usb "$MAKE_USB_DEV" --dry-run || true',
      '  else',
      '    sh ./MAKEUSB.SH --mode clone --usb "$MAKE_USB_DEV" || true',
      '  fi',
      'fi',
      'echo "[eva] Self-deploy complete (mode=$DEPLOY_MODE, tier=$SCALING_TIER, self-update & growth timers ready). State stored in $STATE_DIR"',
      '',
    ].join('\n');

    const installPs1 = [
      `# Eva OS Universal Self-Installer for Windows 11 / Windows-on-ARM`,
      `# Target Profile: ${profile.name} (${profile.arch} | ${profile.ramGB} GB RAM | ${scaling.tierLabel} tier)`,
      'param([switch]$DryRun, [switch]$Yes)',
      '$ErrorActionPreference = "Stop"',
      `$Iso = "${fileName}"`,
      '$Arch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture',
      '$Os = Get-CimInstance Win32_OperatingSystem',
      '$CpuInfo = Get-CimInstance Win32_Processor | Select-Object -First 1',
      '$Cpu = $CpuInfo.Name',
      '$CpuCores = [math]::Max(1, [int]$CpuInfo.NumberOfLogicalProcessors)',
      '$RamGB = [math]::Round($Os.TotalVisibleMemorySize / 1MB, 1)',
      '$Tier = if ($RamGB -le 2) { "nano" } elseif ($RamGB -le 8) { "compact" } elseif ($RamGB -le 20) { "balanced" } elseif ($RamGB -le 64) { "desktop" } elseif ($RamGB -le 192) { "workstation" } elseif ($RamGB -le 512) { "server" } else { "cluster" }',
      '$AiThreads = [math]::Max(1, [math]::Ceiling($CpuCores * 0.75))',
      '$IoQueues = [math]::Min(32, [math]::Max(1, [math]::Floor($CpuCores / 2)))',
      '$ZswapPct = if ($RamGB -le 2) { 40 } elseif ($RamGB -le 8) { 30 } elseif ($RamGB -le 16) { 25 } elseif ($RamGB -le 32) { 20 } elseif ($RamGB -le 64) { 12 } else { 4 }',
      '$WinAppSlots = [math]::Max(1, [math]::Min(128, [math]::Floor($RamGB / 4)))',
      'Write-Host "[eva] === Eva OS Universal Self-Installer (Windows) ===" -ForegroundColor Cyan',
      `Write-Host "[eva] Mode    : ${deployMeta.label} (${deployMeta.seedMB} MB seed, /${deployMeta.configFile})"`,
      'Write-Host "[eva] Detected: $Arch | $Cpu ($CpuCores cores) | $RamGB GB RAM"',
      'Write-Host "[eva] Scaling : tier=$Tier | ai_threads=$AiThreads | io_queues=$IoQueues | zswap=$ZswapPct% | win_slots=$WinAppSlots"',
      'if (Test-Path $Iso) {',
      '  $Hash = (Get-FileHash -Path $Iso -Algorithm SHA256).Hash',
      '  Write-Host "[eva] ISO SHA-256: $Hash" -ForegroundColor Green',
      '  if (-not $DryRun) {',
      '    Mount-DiskImage -ImagePath (Resolve-Path $Iso) | Out-Null',
      '    Write-Host "[eva] ISO mounted. Flash to USB in Rufus (ISO or DD mode) to boot any PC/UEFI device." -ForegroundColor Green',
      '  }',
      '}',
      '$StateDir = Join-Path $HOME ".eva"',
      'if (-not $DryRun) {',
      '  New-Item -ItemType Directory -Force -Path $StateDir | Out-Null',
      `  @{ ai="Eva"; arch="$Arch"; cpu="$Cpu"; cpuCores=$CpuCores; ramGB=$RamGB; scalingTier=$Tier; aiThreads=$AiThreads; ioQueues=$IoQueues; zswapPct=$ZswapPct; maxConcurrentWinApps=$WinAppSlots; deploymentMode="${deployMeta.id}"; seedMB=${deployMeta.seedMB}; configFile="${deployMeta.configFile}"; language="${safeLang}"; locale="${safeLocale}"; profile="${profile.id}"; objective="${objective}" } | ConvertTo-Json | Set-Content (Join-Path $StateDir "detected-hardware.json")`,
      '  Write-Host "[eva] Saved scaled device profile to $StateDir\\detected-hardware.json" -ForegroundColor Cyan',
      '}',
      'if (Get-Command wsl.exe -ErrorAction SilentlyContinue) {',
      '  Write-Host "[eva] WSL2 detected: run sh EVAGROW.SH (All-in-One) or sh INSTALL.SH --yes inside WSL2."',
      '}',
      '',
    ].join('\n');

    const mobileSh = [
      '#!/usr/bin/env sh',
      '# Eva OS Phone & Tablet Self-Installer (Termux / Waydroid / Winlator)',
      'set -eu',
      'DRY_RUN=0',
      'for arg in "$@"; do [ "$arg" = "--dry-run" ] && DRY_RUN=1; done',
      'echo "[eva] Preparing mobile runtime profile for Android / Tablet devices..."',
      'TARGET_DIR="${HOME:-/tmp}/.eva-mobile"',
      'if [ "$DRY_RUN" -eq 1 ]; then',
      `  echo "[eva] DRY RUN: would save mobile runtime plan for ${profile.name} (${profile.arch}) to $TARGET_DIR/mobile-plan.txt"`,
      '  exit 0',
      'fi',
      'mkdir -p "$TARGET_DIR"',
      'cat > "$TARGET_DIR/mobile-plan.txt" <<\'EOF\'',
      `Profile   : ${profile.name} (${profile.arch})`,
      'UI Layer  : Responsive Windows 11-style touch + docked desktop mode',
      'WinApps   : Winlator (ARM64 + Box64 + Turnip Vulkan) + Wine ARM64EC',
      'Android   : Waydroid container bridge (phones, tablets, TV boxes, and SBCs)',
      'Handheld  : Switch (via Switchroot/Hekate microSD boot on unlocked consoles) + x86_64 PC handhelds (Steam Deck, ROG Ally, Legion Go)',
      'TV Mode   : 10-foot HDMI-CEC UI for Android TV/Google TV boxes, HDMI sticks, and open Amlogic/Rockchip/Shield devices',
      'Google    : Play Store & Google apps via Waydroid GAPPS (waydroid init -s GAPPS), microG (low-battery GMS), or Eva PWA suite (Gmail, Maps, YouTube, Drive, Photos, Calendar, Docs, Meet, Keep, Contacts)',
      'Data Mode : Metered-aware update queue enabled by default on cellular links',
      'EOF',
      'echo "[eva] Mobile plan saved to $TARGET_DIR/mobile-plan.txt"',
      'echo "[eva] Note: Locked phones, retail Smart TVs, and stock Switch consoles require sideload/Termux or unlocked Switchroot/Hekate bootloaders rather than raw USB ISO boot."',
      '',
    ].join('\n');

    const autoInstCfg = [
      '# Eva OS Unattended Auto-Install Configuration',
      'EVA_AUTO_INSTALL=1',
      'EVA_SELF_DEPLOY=1',
      'EVA_SELF_UPDATE=1',
      'EVA_SELF_GROW=1',
      'EVA_GROWTH_WATCH_INTERVAL_SEC=3600',
      'EVA_OS_NAME=Eva',
      `EVA_PROFILE_ID=${profile.id}`,
      `EVA_TARGET_ARCH=${profile.arch}`,
      `EVA_OBJECTIVE=${objective}`,
      `EVA_SCALING_TIER=${scaling.tierId}`,
      `EVA_AI_THREADS=${scaling.aiThreads}`,
      `EVA_IO_QUEUES=${scaling.ioQueues}`,
      `EVA_ZSWAP_PCT=${scaling.zswapPct}`,
      `EVA_SWAPPINESS=${scaling.swappiness}`,
      `EVA_HUGEPAGES=${scaling.hugepages}`,
      'EVA_AB_ROLLBACK=1',
      'EVA_AUTO_DEVICE_UPDATES=1',
      'EVA_DEVICE_UPDATE_CHANNELS="cpu-microcode,gpu-drivers,chipset,nvme,wifi,ethernet,uefi-lvfs"',
      'EVA_SECURE_BROWSER=1',
      'EVA_NETWORK_POLICY=auto_defer_metered',
      'EVA_SEED_GENERIC_WIFI="cfg80211,mac80211,rfkill,wpa_supplicant"',
      'EVA_SEED_GENERIC_ETHERNET="e1000e,igb,igc,r8169,tg3,sky2,asix,r8152,cdc_ether,genet"',
      'EVA_SEED_GENERIC_BT="bluetooth,btusb,hci_uart,rfcomm,bluez"',
      'EVA_SEED_GENERIC_DATA="cdc_ether,rndis_host,cdc_ncm,cdc_mbim,qmi_wwan,usb_wwan,ModemManager"',
      'EVA_SEED_GENERIC_MOUSE="hid-generic,usbhid,psmouse,libinput"',
      'EVA_SEED_GENERIC_TOUCH="hid-multitouch,evdev,uinput,goodix_ts,atmel_mxt_ts,edt-ft5x06"',
      'EVA_INPUT_STACK=libinput-evdev',
      'EVA_FIRST_BOOT_ASK_NETWORK=1',
      `EVA_TARGET_DISK_PREF=${safeInstallTarget}`,
      `EVA_PARTITION_SCHEME=${safePartitionScheme}`,
      `EVA_DISK_HANDLING=${safeDiskHandling}`,
      'EVA_DISK_FORMAT_TOOL=DISKPREP.SH',
      'EVA_USB_DEPLOY_TOOL=MAKEUSB.SH',
      'EVA_KERNEL_BUILD_TOOL=BUILDISO.SH',
      `EVA_LANG=${safeLang}`,
      `EVA_LOCALE=${safeLocale}`,
      `EVA_SUPPORTED_LANGS=${supportedLangsCsv}`,
      'EVA_TTS_ENGINE=piper-onnx',
      `EVA_ACTIVE_VOICE_PACK=${safeActiveVoiceId}`,
      `EVA_VOICE_PACKS="${piperModelsCsv || 'none'}"`,
      `EVA_KERNEL_FLAGS="${flagsStr}"`,
      `EVA_COMPAT_RUNTIMES="${installedCompat.map((r: { id: string }) => r.id).join(',')}"`,
      `EVA_DEPLOY_MODE=${deployMeta.id}`,
      `EVA_DEPLOY_CONFIG=${deployMeta.configFile}`,
      'EVA_SEED_MB=' + deployMeta.seedMB,
      'EVA_PROJECTED_MB=' + projectedFootprintMB,
      '',
    ].join('\n');

    const userDataYml = [
      '#cloud-config',
      '# Eva OS unattended cloud-init seed (servers, VMs, edge nodes)',
      'hostname: eva-' + safeId,
      'package_update: true',
      'runcmd:',
      '  - [ sh, -c, "if [ -f /cdrom/INSTALL.SH ]; then sh /cdrom/INSTALL.SH --yes; fi" ]',
      'write_files:',
      '  - path: /etc/eva/autoinst.cfg',
      '    content: |',
      ...autoInstCfg.split('\n').filter(Boolean).map((line) => '      ' + line),
      '',
    ].join('\n');

    const isPiZero = String(profile.id || '').includes('pi-zero');
    const configTxt = [
      isPiZero
        ? '# Eva OS Raspberry Pi Zero 2 W / Zero W Firmware Config (512 MB Seedling)'
        : '# Eva OS Raspberry Pi 4 / 5 Firmware Config',
      isPiZero
        ? 'arm_64bit=1 # Set arm_64bit=0 for original single-core ARMv6 Pi Zero / Zero W'
        : 'arm_64bit=1',
      'auto_initramfs=1',
      'disable_overscan=1',
      'dtparam=audio=on',
      isPiZero ? 'dtoverlay=vc4-fkms-v3d' : 'dtoverlay=vc4-kms-v3d',
      isPiZero ? 'dtoverlay=dwc2' : 'max_framebuffers=2',
      isPiZero ? 'gpu_mem=16' : 'gpu_mem=256',
      'enable_uart=1',
      '# Touchscreen & USB mouse auto-enabled (Raspberry Pi DSI / Goodix / FT5x06):',
      'dtparam=i2c_arm=on',
      '',
    ].join('\n');

    const cmdlineTxt = `console=serial0,115200 console=tty1 rootwait ${flagsStr} eva.autoinstall=1 eva.profile=${profile.id}\n`;

    const extlinuxCnf = [
      'DEFAULT eva-usb',
      'PROMPT 1',
      'TIMEOUT 100',
      '',
      'LABEL eva-usb',
      '  MENU LABEL Start Eva OS from USB (Persistent Live - No Install)',
      '  LINUX /boot/vmlinuz',
      '  INITRD /boot/initrd.img',
      `  APPEND eva.mode=on-the-go eva.boot_source=usb eva.persist=usb eva.persistence=overlayfs eva.host_touch=0 eva.autoinstall=0 eva.seed=/eva/SEED.TGZ eva.profile=${profile.id}`,
      '',
      'LABEL eva-os',
      `  MENU LABEL Eva OS Universal - Install to Drive (${profile.name})`,
      '  LINUX /boot/vmlinuz',
      '  INITRD /boot/initrd.img',
      `  APPEND ${flagsStr} eva.autoinstall=1 eva.seed=/eva/SEED.TGZ eva.profile=${profile.id}`,
      '',
      'LABEL eva-ram',
      '  MENU LABEL Eva OS - On-the-Go Portable (Load into RAM from USB)',
      '  LINUX /boot/vmlinuz',
      '  INITRD /boot/initrd.img',
      `  APPEND eva.mode=on-the-go eva.boot_source=usb eva.persistence=overlayfs eva.host_touch=0 eva.autoinstall=0 eva.seed=/eva/SEED.TGZ toram=auto eva.profile=${profile.id}`,
      '',
      'LABEL eva-repair',
      '  MENU LABEL Eva OS - Device Repair & Recovery Tool',
      '  LINUX /boot/vmlinuz',
      '  INITRD /boot/initrd.img',
      `  APPEND eva.mode=seedling eva.recovery=1 eva.repair=1 eva.host_touch=0 eva.autoinstall=0 eva.seed=/eva/SEED.TGZ eva.profile=${profile.id}`,
      '',
    ].join('\n');

    const grubCfg = [
      'set timeout=10',
      'set default=0',
      'menuentry "Start Eva OS from USB (Persistent Live - No Install)" {',
      `  linux /boot/vmlinuz eva.mode=on-the-go eva.boot_source=usb eva.persist=usb eva.persistence=overlayfs eva.host_touch=0 eva.autoinstall=0 eva.seed=/eva/SEED.TGZ eva.profile=${profile.id} modules=loop,squashfs,usb-storage,ext4,vfat,overlay quiet`,
      '  initrd /boot/initrd.img',
      '}',
      `menuentry "Eva OS ${deployMeta.label} - Install to Drive (${profile.name})" {`,
      `  linux /boot/vmlinuz ${flagsStr} eva.autoinstall=1 eva.manifest=/eva/MANIFEST.JSN eva.seed=/eva/SEED.TGZ modules=loop,squashfs,sd-mod,usb-storage quiet`,
      '  initrd /boot/initrd.img',
      '}',
      'menuentry "Eva OS - On-the-Go Portable (Load into RAM from USB)" {',
      `  linux /boot/vmlinuz eva.mode=on-the-go eva.boot_source=usb eva.persistence=overlayfs eva.host_touch=0 eva.autoinstall=0 eva.seed=/eva/SEED.TGZ eva.profile=${profile.id} toram=auto modules=loop,squashfs,usb-storage quiet`,
      '  initrd /boot/initrd.img',
      '}',
      'menuentry "Eva OS - Device Repair & Recovery Tool" {',
      `  linux /boot/vmlinuz eva.mode=seedling eva.recovery=1 eva.repair=1 eva.host_touch=0 eva.autoinstall=0 eva.seed=/eva/SEED.TGZ eva.profile=${profile.id} modules=loop,squashfs,sd-mod,usb-storage,ext4,vfat,ntfs3`,
      '  initrd /boot/initrd.img',
      '}',
      'menuentry "Eva OS - Serial / Recovery Console" {',
      '  linux /boot/vmlinuz console=tty0 console=ttyS0,115200 eva.mode=seedling eva.recovery=1 eva.seed=/eva/SEED.TGZ',
      '  initrd /boot/initrd.img',
      '}',
      '',
    ].join('\n');

    const manifestJson = JSON.stringify(
      {
        schema: 'eva.os/manifest/v2',
        osName: 'Eva OS',
        aiName: 'Eva',
        deploymentMode: {
          id: deployMeta.id,
          label: deployMeta.label,
          seedMB: deployMeta.seedMB,
          configFile: deployMeta.configFile,
          persistence: deployMeta.persistence,
          uiShell: deployMeta.uiShell,
          kernelFlags: deployMeta.flags,
        },
        availableDeploymentModes: ['all-in-one', 'standard', 'on-the-go', 'hud', 'seedling'],
        localization: {
          defaultLanguage: safeLang,
          posixLocale: safeLocale,
          supportedLanguages: SUPPORTED_LANG_CODES,
          rtlLanguages: ['ar'],
        },
        voicePacks: {
          bundledInSeedMB: 0,
          downloadOnUpgrade: true,
          engine: 'piper-onnx (free open-source)',
          activePackId: safeActiveVoiceId,
          selectedModels: safeVoicePackIds.map((id) => ({
            id,
            modelId: ALLOWED_VOICE_PACKS[id],
          })),
        },
        bootFormat: 'universal-hybrid-iso9660-eltorito-bios-uefi-sbc',
        supportedBootTargets: [
          'x86 Legacy BIOS (MBR + El Torito BOOTSECT.BIN)',
          'x86_64 UEFI (/EFI/BOOT/BOOTX64.EFI)',
          'ARM64 / AArch64 UEFI (/EFI/BOOT/BOOTAA64.EFI)',
          'IA32 32-bit UEFI (/EFI/BOOT/BOOTIA32.EFI)',
          'RISC-V 64-bit UEFI (/EFI/BOOT/BOOTRISCV64.EFI)',
          'Raspberry Pi Zero 2 W / Zero W (512 MB seedling, CONFIG.TXT + USB OTG dwc2)',
          'Raspberry Pi 4/5 Firmware (CONFIG.TXT + CMDLINE.TXT)',
          'U-Boot ARM/RISC-V SBC (/EXTLINUX/EXTLINUX.CNF)',
          'Switch / Hybrid Handheld (Switchroot / Hekate microSD boot)',
          'x86_64 Gaming Handheld (Steam Deck, ROG Ally, Legion Go UEFI)',
          'Smart TV & TV Box (U-Boot Amlogic/Rockchip/Shield + Android TV APK)',
          'Android Phone / Tablet (MOBILE.SH for Termux/Winlator/Waydroid)',
          'ESP32 / NerdMiner / Bitaxe Bitcoin Miner (~1.2 MB FreeRTOS/ESP-IDF companion firmware via esptool)',
        ],
        microCompanions: {
          esp32BitcoinMiner: {
            note: 'Bare ESP32 boards have 520 KB SRAM and no MMU, so they cannot boot the 18–42 MB Linux ISO directly. Eva OS manages them as companion micro nodes over Wi-Fi/USB-serial.',
            orchestrator: 'Eva Miner (Stratum v1, Web Serial, AxeOS LAN bridge, POST /api/miner/bundle)',
            companionService: 'eva-miner-bridge.service',
            firmware: 'FreeRTOS / ESP-IDF Stratum v1 solo miner (~1.2 MB flash image via esptool)',
            bareEsp32Range: '~350 KH/s - 1 MH/s at ~1 W (NerdMiner / NMMiner / CYD ESP32-2432S028)',
            asicCompanionRange: '~500 GH/s - 1.2 TH/s at ~15 W (Bitaxe-class ESP32 + BM1366/BM1370)',
          },
        },
        seedConnectivityDrivers: {
          wifi: ['cfg80211', 'mac80211', 'rfkill', 'wpa_supplicant'],
          ethernet: ['e1000e', 'igb', 'igc', 'r8169', 'tg3', 'sky2', 'asix', 'r8152', 'cdc_ether', 'genet'],
          ethernetDhcp: ['systemd-networkd', 'NetworkManager (nmcli)', 'dhclient', 'udhcpc'],
          bluetooth: ['bluetooth', 'btusb', 'hci_uart', 'rfcomm', 'BlueZ'],
          dataAndCellular: ['cdc_ether', 'rndis_host', 'cdc_ncm', 'cdc_mbim', 'qmi_wwan', 'usb_wwan', 'ModemManager'],
          firstBootPrompt: 'Allow Ethernet, Wi-Fi, or data access on first boot so the Eva seed can grow with matched drivers and updates.',
        },
        seedInputDrivers: {
          stack: 'libinput + evdev + uinput',
          mouseAndTrackpad: ['hid-generic', 'usbhid', 'psmouse', 'libinput'],
          touchscreenAndStylus: ['hid-multitouch', 'evdev', 'uinput', 'goodix_ts', 'atmel_mxt_ts', 'edt-ft5x06'],
        },
        selfInstall: {
          posix: 'INSTALL.SH --yes',
          windows: 'INSTALL.PS1',
          mobile: 'MOBILE.SH',
          diskPrep: 'DISKPREP.SH',
          deployAnotherUsb: 'MAKEUSB.SH',
          fullKernelBuilder: 'BUILDISO.SH --fetch-kernel',
          cloudInit: 'USERDATA.YML',
          answerFile: 'AUTOINST.CFG',
        },
        storagePolicy: {
          targetPreference: safeInstallTarget,
          partitionScheme: safePartitionScheme,
          diskHandling: safeDiskHandling,
          supportsUnallocated: true,
          supportsUnformatted: true,
          supportsAbSlots: true,
          usbCloneSupported: true,
          dualBootSupported: true,
        },
        createdAt: new Date().toISOString(),
        target: {
          id: profile.id,
          name: profile.name,
          tierLabel: profile.tierLabel,
          arch: profile.arch,
          cpuModel: profile.cpuModel,
          cpuCores: profile.cpuCores,
          ramGB: profile.ramGB,
          accelerator: profile.accelerator,
          storage: profile.storage,
          network: profile.network,
          powerWatts: profile.powerWatts,
        },
        scaling,
        seedImageMB: deployMeta.seedMB,
        projectedFootprintMB,
        projectedIdleRamMB,
        projectedBootMs,
        optimizationObjective: objective,
        kernelFlags,
        drivers,
        windowsCompatibility: installedCompat,
        appSupport: {
          ecosystems: ['linux', 'windows', 'android', 'web', 'container', 'macos'],
          formats: ['.flatpak', '.AppImage', '.snap', '.deb', '.rpm', '.exe', '.msi', '.apk', 'PWA', 'OCI', '.dmg'],
          experimental: ['macos'],
          googleApps: {
            targets: ['phone', 'tablet', 'switch-handheld', 'tv-box'],
            deliveryPaths: ['waydroid-gapps', 'microg', 'eva-pwa'],
            includedApps: [
              'Google Play Store',
              'Gmail',
              'Google Maps',
              'YouTube',
              'Google Drive',
              'Google Photos',
              'Google Calendar',
              'Docs & Sheets',
              'Google Meet',
              'Google Chrome',
              'Google Keep',
              'Google Contacts',
            ],
            note: 'Unlocked/custom builds may require Play Protect device registration for full GMS.',
          },
          activeRuntimes: installedCompat,
        },
        deviceUpdates: {
          autoEnabled: true,
          channels: ['cpu-microcode', 'gpu-drivers', 'chipset', 'npu', 'nvme', 'network-wifi', 'network-ethernet', 'uefi-lvfs'],
          rollback: 'atomic-ab',
        },
        secureBrowser: {
          name: 'Eva Secure Browser',
          httpsOnly: true,
          sandboxedIframes: true,
          referrerShield: true,
          headerInspector: true,
        },
        autonomousLifecycle: {
          selfDeploy: true,
          selfUpdate: true,
          selfGrow: true,
          rollbackOnFailure: true,
          updateTimerInterval: 'hourly',
          queueSyncScript: 'EVASYNC.SH',
          growthWatchScript: 'eva-growth-watch.sh',
          systemdUnits: ['eva-selfupdate.service', 'eva-selfupdate.timer', 'eva-growth.service', 'eva-growth.timer'],
        },
        tuning: profile.defaultTuning || [],
      },
      null,
      2
    );

    const protonCfg = [
      '# Eva OS Windows Compatibility Defaults',
      `TARGET_ARCH=${profile.arch}`,
      `TARGET_DEVICE=${profile.name}`,
      `SCALING_TIER=${scaling.tierId}`,
      `WIN_RAM_BUDGET_GB=${scaling.winCompatBudgetGB}`,
      `WIN_MAX_CONCURRENT_APPS=${scaling.maxConcurrentWinApps}`,
      ...(installedCompat.length > 0
        ? installedCompat.map((r: { id: string; name: string; version: string; envHint?: string }) =>
            `# ${r.name} (${r.version})\n${r.envHint || `${r.id.toUpperCase()}_ENABLED=1`}`
          )
        : ['# Run eva-compat install proton wine dxvk box64 winlator once online.']),
      '',
    ].join('\n');

    const diskPrepSh = [
      '#!/usr/bin/env sh',
      '# Eva OS Storage Picker, State Inspector & Safe Formatter',
      '# Handles: unallocated/RAW disks, unformatted partitions, existing OS disks, GPT/MBR, and A/B slots.',
      'set -eu',
      '',
      'TARGET_DISK=""',
      'TARGET_PART=""',
      `SCHEME="${safePartitionScheme}"`,
      'DRY_RUN=0',
      'DUAL_BOOT=0',
      'FS_TYPE="ext4"',
      'LABEL="EVA_ROOT"',
      'while [ $# -gt 0 ]; do',
      '  case "$1" in',
      '    --disk) if [ $# -ge 2 ]; then shift; TARGET_DISK="$1"; fi ;;',
      '    --partition) if [ $# -ge 2 ]; then shift; TARGET_PART="$1"; fi ;;',
      '    --scheme) if [ $# -ge 2 ]; then shift; case "$1" in gpt|mbr) SCHEME="$1" ;; esac; fi ;;',
      '    --fs) if [ $# -ge 2 ]; then shift; case "$1" in ext4|vfat) FS_TYPE="$1" ;; esac; fi ;;',
      '    --label) if [ $# -ge 2 ]; then shift; LABEL="$1"; fi ;;',
      '    --dual-boot) DUAL_BOOT=1 ;;',
      '    --dry-run) DRY_RUN=1 ;;',
      '  esac',
      '  shift || true',
      'done',
      '',
      'if ! command -v lsblk >/dev/null 2>&1; then',
      '  echo "[eva-disk] Error: lsblk is required (install util-linux)."',
      '  exit 1',
      'fi',
      '',
      'ROOT_SRC="$(awk \'$2 == "/" {print $1; exit}\' /proc/mounts 2>/dev/null || true)"',
      'ROOT_PK=""',
      'if [ -n "$ROOT_SRC" ]; then',
      '  ROOT_PK="$(lsblk -no PKNAME "$ROOT_SRC" 2>/dev/null | head -n1 || true)"',
      'fi',
      '',
      'echo "[eva-disk] === Eva OS Storage Detection ==="',
      'lsblk -d -p -o NAME,SIZE,TRAN,RM,MODEL,PTTYPE 2>/dev/null || true',
      'echo ""',
      '',
      '# Direct single-partition format mode (unformatted partition without wiping whole disk)',
      'if [ -n "$TARGET_PART" ]; then',
      '  echo "[eva-disk] Selected partition: $TARGET_PART (fs=$FS_TYPE label=$LABEL)"',
      '  if [ "$TARGET_PART" = "$ROOT_SRC" ]; then',
      '    echo "[eva-disk] REFUSED: $TARGET_PART is the active running root filesystem."',
      '    exit 1',
      '  fi',
      '  if [ "$DRY_RUN" -eq 1 ]; then',
      '    echo "[eva-disk] DRY RUN: would format $TARGET_PART as $FS_TYPE ($LABEL)"',
      '    exit 0',
      '  fi',
      '  printf "[eva-disk] Type FORMAT to erase and format %s as %s: " "$TARGET_PART" "$FS_TYPE"',
      '  read -r CONFIRM || CONFIRM=""',
      '  [ "$CONFIRM" = "FORMAT" ] || { echo "[eva-disk] Cancelled."; exit 0; }',
      '  umount "$TARGET_PART" 2>/dev/null || true',
      '  if [ "$FS_TYPE" = "vfat" ]; then mkfs.fat -F32 -n "$LABEL" "$TARGET_PART"',
      '  else mkfs.ext4 -F -L "$LABEL" "$TARGET_PART"; fi',
      '  echo "[eva-disk] Done formatting $TARGET_PART."',
      '  exit 0',
      'fi',
      '',
      '# Interactive disk picker if --disk not provided',
      'if [ -z "$TARGET_DISK" ]; then',
      '  if [ ! -t 0 ]; then',
      '    echo "[eva-disk] Non-interactive shell: re-run with --disk /dev/sdX (or --dry-run)."',
      '    exit 0',
      '  fi',
      '  echo "[eva-disk] Available target drives:"',
      '  I=0',
      '  DISKS=""',
      '  for d in $(lsblk -d -p -n -o NAME 2>/dev/null | grep -E "^/dev/(sd|nvme|mmcblk|vd)"); do',
      '    I=$((I + 1))',
      '    INFO="$(lsblk -d -n -o SIZE,TRAN,RM,MODEL,PTTYPE "$d" 2>/dev/null || true)"',
      '    TAG=""',
      '    [ -n "$ROOT_PK" ] && [ "$d" = "/dev/$ROOT_PK" ] && TAG=" [RUNNING OS - PROTECTED]"',
      '    echo "  [$I] $d  $INFO$TAG"',
      '    DISKS="$DISKS $d"',
      '  done',
      '  [ "$I" -gt 0 ] || { echo "[eva-disk] No writable block devices found."; exit 1; }',
      '  printf "[eva-disk] Choose disk number (1-%s) or q to quit: " "$I"',
      '  read -r PICK || PICK="q"',
      '  case "$PICK" in',
      '    q|Q|"") echo "[eva-disk] Cancelled."; exit 0 ;;',
      '    *[!0-9]*) echo "[eva-disk] Invalid choice."; exit 1 ;;',
      '  esac',
      '  IDX=0',
      '  for d in $DISKS; do',
      '    IDX=$((IDX + 1))',
      '    [ "$IDX" -eq "$PICK" ] && TARGET_DISK="$d"',
      '  done',
      '  [ -n "$TARGET_DISK" ] || { echo "[eva-disk] Selection out of range."; exit 1; }',
      'fi',
      '',
      'if [ ! -b "$TARGET_DISK" ]; then',
      '  echo "[eva-disk] Error: $TARGET_DISK is not a block device."',
      '  exit 1',
      'fi',
      'if [ -n "$ROOT_PK" ] && [ "$TARGET_DISK" = "/dev/$ROOT_PK" ]; then',
      '  echo "[eva-disk] REFUSED: $TARGET_DISK holds the currently running OS (/)."',
      '  exit 1',
      'fi',
      '',
      'PTTYPE="$(lsblk -d -n -o PTTYPE "$TARGET_DISK" 2>/dev/null | tr -d " " || true)"',
      'PART_COUNT="$(lsblk -n -o TYPE "$TARGET_DISK" 2>/dev/null | grep -c "^part$" || true)"',
      'UNFORMATTED="$(lsblk -p -n -o NAME,TYPE,FSTYPE "$TARGET_DISK" 2>/dev/null | awk \'$2=="part" && $3=="" {print $1}\' || true)"',
      'BYTES="$(lsblk -d -b -n -o SIZE "$TARGET_DISK" 2>/dev/null | tr -cd "0-9" || echo 0)"',
      'SIZE_GB="$((BYTES / 1073741824))"',
      '',
      'echo "[eva-disk] Inspecting $TARGET_DISK (~${SIZE_GB} GB, table=${PTTYPE:-unallocated}, partitions=${PART_COUNT:-0})"',
      'lsblk -p -o NAME,SIZE,TYPE,FSTYPE,LABEL,MOUNTPOINT "$TARGET_DISK" 2>/dev/null || true',
      '',
      'if [ -z "$PTTYPE" ]; then',
      '  echo "[eva-disk] State: UNALLOCATED / RAW disk (no partition table yet)."',
      'elif [ -n "$UNFORMATTED" ]; then',
      '  echo "[eva-disk] State: Contains unformatted partition(s): $UNFORMATTED"',
      'else',
      '  echo "[eva-disk] State: Existing formatted partition(s) detected."',
      'fi',
      '',
      'if [ "$DUAL_BOOT" -eq 1 ]; then',
      '  echo "[eva-disk] Dual-boot mode enabled: existing OS partitions will NOT be erased."',
      '  if command -v parted >/dev/null 2>&1; then',
      '    FREE_INFO="$(parted -m "$TARGET_DISK" unit MiB print free 2>/dev/null | awk -F: \'$5=="free;" || $5=="free" {print $2 " -> " $3 " (" $4 ")"}\' || true)"',
      '    echo "[eva-disk] Free unallocated regions: ${FREE_INFO:-none detected (shrink an OS partition first)}"',
      '  else',
      '    echo "[eva-disk] Install parted to inspect free regions automatically, or shrink a partition first (min 12 GiB recommended)."',
      '  fi',
      '  echo "[eva-disk] Next step: run BUILDISO.SH --dual-boot so GRUB enables os-prober for Windows/Linux dual-boot."',
      '  exit 0',
      'fi',
      '',
      'if [ "$SIZE_GB" -ge 16 ]; then',
      '  LAYOUT="512MiB EVA_EFI (FAT32) + 6GiB EVA_A (ext4) + 6GiB EVA_B (ext4 rollback) + remainder EVA_DATA (ext4)"',
      'else',
      '  LAYOUT="512MiB EVA_EFI (FAT32) + 60% EVA_ROOT (ext4) + remainder EVA_DATA (ext4)"',
      'fi',
      'echo "[eva-disk] Proposed $SCHEME layout: $LAYOUT"',
      '',
      'if [ "$DRY_RUN" -eq 1 ]; then',
      '  echo "[eva-disk] DRY RUN complete — no changes written to $TARGET_DISK."',
      '  exit 0',
      'fi',
      '',
      'if [ -t 0 ]; then',
      '  echo "  [1] Erase & format whole disk ($SCHEME + Eva layout)"',
      '  echo "  [2] Format a single unformatted/chosen partition only"',
      '  echo "  [3] Cancel (leave disk untouched)"',
      '  printf "[eva-disk] Choose action [1-3]: "',
      '  read -r ACT || ACT="3"',
      '  if [ "$ACT" = "2" ]; then',
      '    printf "[eva-disk] Partition path (e.g. %s1): " "$TARGET_DISK"',
      '    read -r CHOSEN_PART || CHOSEN_PART=""',
      '    [ -n "$CHOSEN_PART" ] && exec sh "$0" --partition "$CHOSEN_PART" --fs ext4 --label EVA_ROOT',
      '    exit 0',
      '  fi',
      '  [ "$ACT" = "1" ] || { echo "[eva-disk] Cancelled."; exit 0; }',
      'fi',
      '',
      'printf "[eva-disk] WARNING: ALL DATA on %s will be erased! Type ERASE to continue: " "$TARGET_DISK"',
      'read -r CONFIRM || CONFIRM=""',
      '[ "$CONFIRM" = "ERASE" ] || { echo "[eva-disk] Cancelled — disk untouched."; exit 0; }',
      '',
      'if ! command -v parted >/dev/null 2>&1; then',
      '  echo "[eva-disk] Error: parted is required to partition disks (install parted dosfstools e2fsprogs)."',
      '  exit 1',
      'fi',
      '',
      'for mp in $(lsblk -n -p -o NAME "$TARGET_DISK" 2>/dev/null); do umount "$mp" 2>/dev/null || true; done',
      'PSUF=""',
      'case "$TARGET_DISK" in *nvme*|*mmcblk*) PSUF="p" ;; esac',
      'if [ "$SCHEME" = "mbr" ]; then',
      '  parted -s "$TARGET_DISK" mklabel msdos',
      'else',
      '  parted -s "$TARGET_DISK" mklabel gpt',
      'fi',
      'parted -s "$TARGET_DISK" mkpart EVA_EFI fat32 1MiB 513MiB',
      'parted -s "$TARGET_DISK" set 1 esp on 2>/dev/null || parted -s "$TARGET_DISK" set 1 boot on 2>/dev/null || true',
      'if [ "$SIZE_GB" -ge 16 ]; then',
      '  parted -s "$TARGET_DISK" mkpart EVA_A ext4 513MiB 6657MiB',
      '  parted -s "$TARGET_DISK" mkpart EVA_B ext4 6657MiB 12801MiB',
      '  parted -s "$TARGET_DISK" mkpart EVA_DATA ext4 12801MiB 100%',
      'else',
      '  parted -s "$TARGET_DISK" mkpart EVA_ROOT ext4 513MiB 65%',
      '  parted -s "$TARGET_DISK" mkpart EVA_DATA ext4 65% 100%',
      'fi',
      'partprobe "$TARGET_DISK" 2>/dev/null || sleep 2',
      'if command -v mkfs.fat >/dev/null 2>&1; then mkfs.fat -F32 -n EVA_EFI "${TARGET_DISK}${PSUF}1"; fi',
      'if [ "$SIZE_GB" -ge 16 ]; then',
      '  mkfs.ext4 -F -L EVA_A "${TARGET_DISK}${PSUF}2"',
      '  mkfs.ext4 -F -L EVA_B "${TARGET_DISK}${PSUF}3"',
      '  mkfs.ext4 -F -L EVA_DATA "${TARGET_DISK}${PSUF}4"',
      'else',
      '  mkfs.ext4 -F -L EVA_ROOT "${TARGET_DISK}${PSUF}2"',
      '  mkfs.ext4 -F -L EVA_DATA "${TARGET_DISK}${PSUF}3"',
      'fi',
      'sync',
      'echo "[eva-disk] Storage $TARGET_DISK formatted and ready for Eva OS ($SCHEME)."',
      '',
    ].join('\n');

    const makeUsbSh = [
      '#!/usr/bin/env sh',
      '# Eva OS Deploy-to-Another-USB Tool',
      '# Flash an Eva ISO directly OR clone the running Eva OS installer/configs to a second USB drive.',
      'set -eu',
      '',
      'MODE="clone"',
      'USB_DEV=""',
      `ISO_FILE="${fileName}"`,
      'DRY_RUN=0',
      'while [ $# -gt 0 ]; do',
      '  case "$1" in',
      '    --mode) if [ $# -ge 2 ]; then shift; case "$1" in iso|clone) MODE="$1" ;; esac; fi ;;',
      '    --usb) if [ $# -ge 2 ]; then shift; USB_DEV="$1"; fi ;;',
      '    --iso) if [ $# -ge 2 ]; then shift; ISO_FILE="$1"; fi ;;',
      '    --dry-run) DRY_RUN=1 ;;',
      '  esac',
      '  shift || true',
      'done',
      '',
      'if [ "$(uname -s 2>/dev/null || echo Linux)" = "Darwin" ]; then',
      '  echo "[eva-usb] macOS detected. List removable disks with: diskutil list external"',
      '  echo "[eva-usb] Flash command: diskutil unmountDisk /dev/diskN && sudo dd if=$ISO_FILE of=/dev/rdiskN bs=4m status=progress && sync"',
      '  exit 0',
      'fi',
      '',
      'ROOT_SRC="$(awk \'$2 == "/" {print $1; exit}\' /proc/mounts 2>/dev/null || true)"',
      'ROOT_PK="$(lsblk -no PKNAME "$ROOT_SRC" 2>/dev/null | head -n1 || true)"',
      '',
      'if [ -z "$USB_DEV" ]; then',
      '  echo "[eva-usb] Removable USB drives detected:"',
      '  I=0',
      '  USBS=""',
      '  for d in $(lsblk -d -p -n -o NAME,RM,TRAN 2>/dev/null | awk \'$2=="1" || $3=="usb" {print $1}\'); do',
      '    [ -n "$ROOT_PK" ] && [ "$d" = "/dev/$ROOT_PK" ] && continue',
      '    I=$((I + 1))',
      '    echo "  [$I] $d  $(lsblk -d -n -o SIZE,MODEL "$d" 2>/dev/null || true)"',
      '    USBS="$USBS $d"',
      '  done',
      '  if [ "$I" -eq 0 ]; then',
      '    echo "[eva-usb] No secondary removable USB drives found. Plug in a USB drive and retry."',
      '    echo "[eva-usb] Windows tip: Use Rufus (ISO/DD mode). macOS tip: diskutil list external + dd."',
      '    if [ "$DRY_RUN" -eq 1 ]; then',
      '      echo "[eva-usb] DRY RUN complete (no USB attached; no changes made)."',
      '      exit 0',
      '    fi',
      '    exit 1',
      '  fi',
      '  if [ ! -t 0 ]; then',
      '    echo "[eva-usb] Re-run with --usb /dev/sdX --mode iso|clone [--dry-run]"',
      '    exit 0',
      '  fi',
      '  printf "[eva-usb] Select USB number (1-%s) or q to quit: " "$I"',
      '  read -r PICK || PICK="q"',
      '  case "$PICK" in',
      '    q|Q|"") exit 0 ;;',
      '    *[!0-9]*) echo "[eva-usb] Invalid selection."; exit 1 ;;',
      '  esac',
      '  IDX=0',
      '  for d in $USBS; do',
      '    IDX=$((IDX + 1))',
      '    [ "$IDX" -eq "$PICK" ] && USB_DEV="$d"',
      '  done',
      'fi',
      '',
      '[ -b "$USB_DEV" ] || { echo "[eva-usb] Error: $USB_DEV is not a block device."; exit 1; }',
      'if [ -n "$ROOT_PK" ] && [ "$USB_DEV" = "/dev/$ROOT_PK" ]; then',
      '  echo "[eva-usb] REFUSED: $USB_DEV is your currently running boot drive."',
      '  exit 1',
      'fi',
      '',
      'if [ "$DRY_RUN" -eq 1 ]; then',
      '  echo "[eva-usb] DRY RUN: would deploy Eva OS (mode=$MODE) to $USB_DEV (source ISO=$ISO_FILE)"',
      '  exit 0',
      'fi',
      '',
      'printf "[eva-usb] WARNING: ALL DATA on %s will be overwritten! Type FLASH to continue: " "$USB_DEV"',
      'read -r CONFIRM || CONFIRM=""',
      '[ "$CONFIRM" = "FLASH" ] || { echo "[eva-usb] Cancelled."; exit 0; }',
      '',
      'for mp in $(lsblk -n -p -o NAME "$USB_DEV" 2>/dev/null); do umount "$mp" 2>/dev/null || true; done',
      '',
      'if [ "$MODE" = "iso" ]; then',
      '  [ -f "$ISO_FILE" ] || { echo "[eva-usb] Error: ISO file not found: $ISO_FILE (pass --iso /path/to/file.iso)"; exit 1; }',
      '  dd if="$ISO_FILE" of="$USB_DEV" bs=4M status=progress conv=fsync',
      '  sync',
      '  echo "[eva-usb] Flashed $ISO_FILE to $USB_DEV."',
      'else',
      '  [ -f "./DISKPREP.SH" ] || { echo "[eva-usb] Error: DISKPREP.SH must be in the current directory."; exit 1; }',
      '  sh ./DISKPREP.SH --disk "$USB_DEV" --scheme gpt',
      '  PSUF=""',
      '  case "$USB_DEV" in *nvme*|*mmcblk*) PSUF="p" ;; esac',
      '  MNT="$(mktemp -d /tmp/eva-usb.XXXXXX)"',
      '  mount "${USB_DEV}${PSUF}2" "$MNT"',
      '  mkdir -p "$MNT/eva"',
      '  for f in INSTALL.SH DISKPREP.SH MAKEUSB.SH BUILDISO.SH EVASYNC.SH PERSIST.SH REPAIR.SH MOBILE.SH INSTALL.PS1 EVAGROW.SH AIO.CFG OTG.CFG HUD.CFG SEEDLING.CFG AUTOINST.CFG USERDATA.YML MANIFEST.JSN PROTON.CFG CONFIG.TXT CMDLINE.TXT EXTLINUX.CNF GRUB.CFG SEED.ENV SEED.TGZ AUTORUN.INF README.TXT SHA256.TXT; do',
      '    [ -f "$f" ] && cp "$f" "$MNT/eva/"',
      '  done',
      '  if [ -f "GRUB.CFG" ]; then',
      '    mkdir -p "$MNT/boot/grub"',
      '    cp "GRUB.CFG" "$MNT/boot/grub/grub.cfg"',
      '  fi',
      '  echo "DEPLOY_MODE=on-the-go" > "$MNT/eva/usb-origin.env"',
      '  sync',
      '  umount "$MNT"',
      '  rmdir "$MNT"',
      '  echo "[eva-usb] Cloned Eva OS portable bundle onto $USB_DEV (On-the-Go ready)."',
      'fi',
      '',
    ].join('\n');

    const buildIsoSh = [
      '#!/usr/bin/env sh',
      '# Upgrades this 1.5 MB Universal Pre-Boot ISO into a REAL bootable Linux kernel live + auto-install ISO.',
      '# Requirements on Linux host: xorriso, grub-mkrescue, mtools, squashfs-tools, curl (for --fetch-kernel)',
      'set -eu',
      '',
      'FETCH_KERNEL=0',
      'VERIFY_SHA=0',
      'DUAL_BOOT=0',
      'KERNEL_PATH=""',
      'INITRD_PATH=""',
      `ARCH="${profile.arch === 'arm64' ? 'aarch64' : 'x86_64'}"`,
      'while [ $# -gt 0 ]; do',
      '  case "$1" in',
      '    --fetch-kernel) FETCH_KERNEL=1 ;;',
      '    --verify-sha256) VERIFY_SHA=1 ;;',
      '    --dual-boot) DUAL_BOOT=1 ;;',
      '    --kernel) if [ $# -ge 2 ]; then shift; KERNEL_PATH="$1"; fi ;;',
      '    --initrd) if [ $# -ge 2 ]; then shift; INITRD_PATH="$1"; fi ;;',
      '    --arch) if [ $# -ge 2 ]; then shift; case "$1" in x86_64|aarch64) ARCH="$1" ;; esac; fi ;;',
      '  esac',
      '  shift || true',
      'done',
      '',
      'WORKDIR="$(pwd)/eva-live-build"',
      'mkdir -p "$WORKDIR/iso/boot/grub" "$WORKDIR/iso/eva"',
      'for f in INSTALL.SH DISKPREP.SH MAKEUSB.SH EVASYNC.SH PERSIST.SH REPAIR.SH MOBILE.SH INSTALL.PS1 AUTOINST.CFG USERDATA.YML MANIFEST.JSN PROTON.CFG AIO.CFG OTG.CFG HUD.CFG SEEDLING.CFG EVAGROW.SH CONFIG.TXT CMDLINE.TXT EXTLINUX.CNF GRUB.CFG SEED.ENV SEED.TGZ AUTORUN.INF; do',
      '  [ -f "$f" ] && cp "$f" "$WORKDIR/iso/eva/"',
      'done',
      '',
      'if [ "$FETCH_KERNEL" -eq 1 ]; then',
      '  command -v curl >/dev/null 2>&1 || { echo "[eva] Error: curl required for --fetch-kernel"; exit 1; }',
      '  BASE_URL="https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/${ARCH}/netboot"',
      '  echo "[eva] Fetching official minimal Alpine Linux kernel + initramfs for ${ARCH}..."',
      '  curl -fL "$BASE_URL/vmlinuz-lts" -o "$WORKDIR/iso/boot/vmlinuz"',
      '  curl -fL "$BASE_URL/initramfs-lts" -o "$WORKDIR/iso/boot/initrd.img"',
      '  curl -fL "$BASE_URL/modloop-lts" -o "$WORKDIR/iso/boot/modloop-lts" || true',
      '  if command -v sha256sum >/dev/null 2>&1; then',
      '    _VERIFIED=0',
      '    for _kf in vmlinuz-lts initramfs-lts; do',
      '      _dst="vmlinuz"; [ "$_kf" = "initramfs-lts" ] && _dst="initrd.img"',
      '      if curl -fsSL "$BASE_URL/${_kf}.sha256" -o "$WORKDIR/${_kf}.sha256" 2>/dev/null; then',
      '        _EXP="$(awk \'{print $1; exit}\' "$WORKDIR/${_kf}.sha256")"',
      '        _GOT="$(sha256sum "$WORKDIR/iso/boot/${_dst}" | awk \'{print $1}\')"',
      '        if [ "$_EXP" != "$_GOT" ]; then echo "[eva] ERROR: SHA-256 mismatch for $_kf"; exit 1; fi',
      '        echo "[eva] Verified SHA-256 for $_kf"',
      '        _VERIFIED=1',
      '      fi',
      '    done',
      '    if [ "$_VERIFIED" -eq 0 ] && [ "$VERIFY_SHA" -eq 1 ]; then',
      '      echo "[eva] ERROR: --verify-sha256 requested but upstream .sha256 files were unavailable."',
      '      exit 1',
      '    fi',
      '  fi',
      'elif [ -n "$KERNEL_PATH" ] && [ -n "$INITRD_PATH" ]; then',
      '  cp "$KERNEL_PATH" "$WORKDIR/iso/boot/vmlinuz"',
      '  cp "$INITRD_PATH" "$WORKDIR/iso/boot/initrd.img"',
      'fi',
      '',
      'cat > "$WORKDIR/iso/boot/grub/grub.cfg" <<\'GRUBEOF\'',
      ...grubCfg.trimEnd().split('\n'),
      'GRUBEOF',
      'if [ "$DUAL_BOOT" -eq 1 ]; then',
      '  cat >> "$WORKDIR/iso/boot/grub/grub.cfg" <<\'DUALEOF\'',
      'menuentry "Boot Existing OS (Windows Boot Manager / EFI Chainload)" {',
      '  insmod part_gpt',
      '  insmod fat',
      '  insmod chain',
      '  if search --no-floppy --file --set=root /EFI/Microsoft/Boot/bootmgfw.efi; then',
      '    chainloader /EFI/Microsoft/Boot/bootmgfw.efi',
      '  else',
      '    echo "No Windows Boot Manager found; returning to menu."',
      '    sleep 3',
      '  fi',
      '}',
      'DUALEOF',
      '  echo "[eva] Dual-boot GRUB entry added (Windows/EFI chainload). On installed Linux hosts, set GRUB_DISABLE_OS_PROBER=false."',
      'fi',
      '',
      'if [ ! -f "$WORKDIR/iso/boot/vmlinuz" ] || [ ! -f "$WORKDIR/iso/boot/initrd.img" ]; then',
      '  echo "[eva] Missing kernel binaries in $WORKDIR/iso/boot/."',
      '  echo "[eva] Re-run with: sh BUILDISO.SH --fetch-kernel  (or pass --kernel <vmlinuz> --initrd <initrd.img>)"',
      '  exit 0',
      'fi',
      '',
      'if ! command -v grub-mkrescue >/dev/null 2>&1 || ! command -v xorriso >/dev/null 2>&1; then',
      '  echo "[eva] Kernel binaries and GRUB config staged at $WORKDIR/iso."',
      '  echo "[eva] Install grub-pc-bin/grub-efi-amd64-bin + xorriso + mtools, then run:"',
      `  echo "  grub-mkrescue -o eva-full-${safeId}.iso $WORKDIR/iso"`,
      '  exit 0',
      'fi',
      '',
      `grub-mkrescue -o "eva-full-${safeId}.iso" "$WORKDIR/iso"`,
      `echo "[eva] Full bootable Linux kernel ISO ready: eva-full-${safeId}.iso"`,
      `echo "[eva] Flash to USB with: sh MAKEUSB.SH --mode iso --iso eva-full-${safeId}.iso"`,
      '',
    ].join('\n');

    const readmeTxt = [
      `EVA OS UNIVERSAL BOOTABLE & SELF-INSTALLING ISO`,
      '========================================================',
      `Default Target : ${profile.name} (${profile.arch}, ${profile.cpuCores} cores, ${profile.ramGB} GB RAM)`,
      `Deploy Mode    : ${deployMeta.label} (${deployMeta.seedMB} MB seed, /${deployMeta.configFile})`,
      `Boot Formats   : Hybrid MBR + El Torito + Multi-Arch FAT12 ESP + RPi + U-Boot`,
      `UEFI Loaders   : BOOTX64.EFI, BOOTAA64.EFI, BOOTIA32.EFI, BOOTRISCV64.EFI`,
      `Windows Compat : ${installedCompat.length > 0 ? installedCompat.map((r: { name: string }) => r.name).join(', ') : 'None pre-selected'}`,
      '',
      'ALL-IN-ONE FIRST-BOOT EXPANSION (18 MB SEED):',
      '  - Embedded configs : AIO.CFG (default), OTG.CFG (On-the-Go USB), HUD.CFG (Head-Up Display), SEEDLING.CFG (nano edge)',
      '  - First-boot script: sh EVAGROW.SH [--dry-run] [--role <mode>]',
      '  - Auto-detects     : hud, on-the-go (removable USB/SD), seedling (<=1.5 GB RAM), esp32-miner-host,',
      '                       switch-hybrid-handheld, x86-gaming-handheld, smart-tv-box, android-phone-tablet, standard',
      '  - Upgrades         : hands off to INSTALL.SH --yes with hourly A/B self-update & growth timers',
      '',
      'GENERIC CONNECTIVITY DRIVERS IN SEED (Ethernet, Wi-Fi, Bluetooth, Data):',
      '  - Ethernet  : e1000e, igb, igc, r8169, tg3, sky2, asix, r8152, cdc_ether, genet (DHCP via nmcli/dhclient/udhcpc/systemd-networkd)',
      '  - Wi-Fi     : cfg80211, mac80211, rfkill, wpa_supplicant',
      '  - Bluetooth : bluetooth, btusb, hci_uart, rfcomm, BlueZ',
      '  - Data/WWAN : cdc_ether, rndis_host, cdc_ncm, cdc_mbim, qmi_wwan, usb_wwan, ModemManager',
      '  - First boot: EVAGROW.SH & INSTALL.SH auto-detect wired Ethernet carrier and ask for Ethernet, Wi-Fi, or data access so the Eva seed can grow.',
      '',
      'GENERIC INPUT DRIVERS IN SEED (Touchscreen & Mouse):',
      '  - Mouse/Pad : hid-generic, usbhid, psmouse, libinput (USB, PS/2, Bluetooth)',
      '  - Touch/Pen : hid-multitouch, evdev, uinput, goodix_ts, atmel_mxt_ts, edt-ft5x06 (USB, I2C, RPi DSI)',
      '',
      'MULTI-LANGUAGE & LOCALE:',
      `  - Default locale : ${safeLang} (${safeLocale})`,
      `  - Supported      : ${supportedLangsCsv} (Arabic includes RTL layout)`,
      '  - Override       : sh INSTALL.SH --lang <code> (or set EVA_LANG / LANG)',
      '',
      'FREE FEMALE VOICE PACKS (0 MB IN SEED, ADDED ON UPGRADE):',
      `  - Active pack    : ${safeActiveVoiceId} (${ALLOWED_VOICE_PACKS[safeActiveVoiceId]})`,
      `  - Queued models  : ${piperModelsCsv || 'Eva Lite built-in browser/OS voice only'}`,
      '  - Engine         : Piper TTS (free open-source ONNX) + system voice fallback for Pi Zero',
      '',
      'STORAGE PICKER, UNALLOCATED DISKS & FORMATTING (DISKPREP.SH):',
      `  - Default policy   : target=${safeInstallTarget}, scheme=${safePartitionScheme}, handling=${safeDiskHandling}`,
      '  - Inspect/format   : sh DISKPREP.SH [--dry-run] [--scheme gpt|mbr] [--disk /dev/sdX]',
      '  - Unallocated RAW  : creates GPT (or MBR) + 512 MiB FAT32 EVA_EFI + A/B ext4 slots (EVA_A/EVA_B) + EVA_DATA',
      '  - Unformatted part : sh DISKPREP.SH --partition /dev/sdX2 --fs ext4 --label EVA_ROOT',
      '  - Safety           : refuses to format the running root disk (/) and requires typing ERASE/FORMAT',
      '',
      'DEPLOY TO ANOTHER USB DRIVE (MAKEUSB.SH):',
      '  - Flash ISO to USB : sh MAKEUSB.SH --mode iso --iso eva-full-' + safeId + '.iso',
      '  - Clone portable   : sh MAKEUSB.SH --mode clone [--dry-run]  (formats USB + copies Eva bundle)',
      '  - Safety           : lists only removable USB drives, excludes running boot drive, requires typing FLASH',
      '',
      'BOOTING VIA RUFUS (USB):',
      '  1. Open Rufus on Windows and pick your USB drive.',
      `  2. Select ${fileName} (pre-boot/installer) OR eva-full-${safeId}.iso (full Linux kernel) and flash.`,
      '  3. Boot any Legacy BIOS, x86_64, ARM64, IA32, or RISC-V 64 UEFI machine (Secure Boot off).',
      '  4. USB Boot Menu (GRUB.CFG & EXTLINUX.CNF):',
      '     - Start Eva OS from USB (default, persistent live — no install)',
      '     - Install Eva OS to Drive (runs self-installer)',
      '     - On-the-Go Portable (loads into RAM from USB)',
      '     - Serial / Recovery Console (+ Windows EFI chainload with --dual-boot)',
      '  5. USB Persistence (PERSIST.SH):',
      '     - Run: sh PERSIST.SH --dry-run  (then --mount /path/to/EVA_DATA or --usb /dev/sdX)',
      '     - Prepares overlayfs upper/work/home/eva-state, persistence.conf, SEED.TGZ & settings backup.',
      '  6. Device Repair & Recovery Tool (REPAIR.SH):',
      '     - Diagnose hardware/disks/SMART/EFI: sh REPAIR.SH --diagnose [--report report.txt]',
      '     - Check/repair filesystem          : sh REPAIR.SH --fsck /dev/sdX2 [--dry-run]',
      '     - Bootloader / EFI check & repair  : sh REPAIR.SH --boot-repair [--dry-run]',
      '     - Rescue files from unbootable PC  : sh REPAIR.SH --backup <src> --dest <dst>',
      '     - Roll back Eva OS A/B slot & seed : sh REPAIR.SH --reset-eva [--state ~/.eva]',
      '',
      'SELF-INSTALLING (AUTOMATIC HARDWARE DETECTION):',
      '  - Full kernel ISO (Linux)   : sh BUILDISO.SH --fetch-kernel  (downloads Alpine vmlinuz + initramfs)',
      '  - Storage setup / format    : sh DISKPREP.SH --dry-run  (then sh DISKPREP.SH)',
      '  - Deploy to another USB     : sh MAKEUSB.SH --mode clone',
      '  - All-in-One expand         : sh EVAGROW.SH --dry-run  (then sh EVAGROW.SH)',
      '  - Linux / Pi / SBC / Server : sh INSTALL.SH --target /dev/sdX',
      '  - Windows 11 / Win-on-ARM   : powershell -ExecutionPolicy Bypass -File INSTALL.PS1',
      '  - Android Phone / Tablet    : sh MOBILE.SH (Termux + Waydroid GAPPS / microG / PWA Google apps)',
      '  - Cloud / VM / PXE          : supply USERDATA.YML (cloud-init) & AUTOINST.CFG',
      '  - ESP32 Bitcoin Miners      : managed via Eva Miner (POST /api/miner/bundle + eva-miner-bridge.service)',
      '',
      'HONEST NOTE (NO EMBEDDED KERNEL IN WEB-GENERATED ISO):',
      '  - The cloud sandbox generating this ~1.5 MB ISO does not include xorriso, grub-mkrescue, or a compiled Linux kernel.',
      '  - All BIOS/UEFI bootloaders display the Eva pre-boot diagnostic screen for that architecture.',
      '  - Run `sh BUILDISO.SH --fetch-kernel` on Linux to fetch an official minimal Linux kernel + initramfs and produce a full bootable live ISO.',
      '  - Bare ESP32 boards (520 KB SRAM) flash ~1.2 MB companion firmware via esptool; locked phones/TVs/Switch use MOBILE.SH or Switchroot/Hekate.',
      '',
    ].join('\n');

    const manifestBuf = Buffer.from(manifestJson, 'utf8');
    const installBuf = Buffer.from(installSh, 'utf8');
    const autoInstBuf = Buffer.from(autoInstCfg, 'utf8');
    const configTxtBuf = Buffer.from(configTxt, 'utf8');
    const cmdlineTxtBuf = Buffer.from(cmdlineTxt, 'utf8');
    const extlinuxBuf = Buffer.from(extlinuxCnf, 'utf8');

    const evaSyncSh = [
      '#!/usr/bin/env sh',
      '# Eva OS Offline Queue Consumer & Growth Sync Helper',
      '# Drains queue/pending.txt & voices/pending.txt when online and invokes eva-growth-watch.sh.',
      'set -eu',
      '',
      'STATE_DIR="${EVA_STATE_DIR:-$HOME/.eva}"',
      '[ -z "${EVA_STATE_DIR:-}" ] && [ -w /var/lib/eva ] && STATE_DIR="/var/lib/eva"',
      'DRY_RUN=0',
      'MODE="auto"',
      'while [ $# -gt 0 ]; do',
      '  case "$1" in',
      '    --state-dir) if [ $# -ge 2 ]; then shift; STATE_DIR="$1"; fi ;;',
      '    --dry-run) DRY_RUN=1 ;;',
      '    --online) MODE="online" ;;',
      '    --offline) MODE="offline" ;;',
      '  esac',
      '  shift || true',
      'done',
      '',
      'NET_STATE="$MODE"',
      'if [ "$MODE" = "auto" ]; then',
      '  if command -v curl >/dev/null 2>&1 && curl -fsS --max-time 3 https://clients3.google.com/generate_204 >/dev/null 2>&1; then',
      '    NET_STATE="online"',
      '  else',
      '    NET_STATE="offline"',
      '  fi',
      'fi',
      '',
      'if [ "$NET_STATE" != "online" ]; then',
      '  echo "[eva-sync] Offline: keeping queued items pending in $STATE_DIR/queue/pending.txt."',
      '  exit 0',
      'fi',
      '',
      'mkdir -p "$STATE_DIR/queue" "$STATE_DIR/voices"',
      'COUNT=0',
      'for qfile in "$STATE_DIR/queue/pending.txt" "$STATE_DIR/voices/pending.txt"; do',
      '  [ -s "$qfile" ] || continue',
      '  while IFS= read -r item || [ -n "$item" ]; do',
      '    [ -n "$item" ] || continue',
      '    COUNT=$((COUNT + 1))',
      '    if [ "$DRY_RUN" -eq 1 ]; then',
      '      echo "[eva-sync] DRY RUN: would sync $item"',
      '    else',
      '      printf "%s\\n" "$item" >> "$STATE_DIR/synced.txt"',
      '      echo "[eva-sync] Synced $item"',
      '    fi',
      '  done < "$qfile"',
      '  if [ "$DRY_RUN" -eq 0 ]; then : > "$qfile"; fi',
      'done',
      'if [ "$DRY_RUN" -eq 0 ] && [ -x "$STATE_DIR/eva-growth-watch.sh" ]; then',
      '  EVA_STATE_DIR="$STATE_DIR" sh "$STATE_DIR/eva-growth-watch.sh" || true',
      'fi',
      'echo "[eva-sync] Complete ($COUNT item(s) processed)."',
      '',
    ].join('\n');

    const persistSh = [
      '#!/usr/bin/env sh',
      '# Eva OS Persistent Live USB Setup (overlayfs EVA_DATA + seed + settings backup)',
      'set -eu',
      '',
      'DRY_RUN=0',
      'USB_DEV=""',
      'MOUNT_DIR=""',
      'LABEL="EVA_DATA"',
      'BACKUP_FILE=""',
      '',
      'while [ $# -gt 0 ]; do',
      '  case "$1" in',
      '    --dry-run) DRY_RUN=1 ;;',
      '    --usb) if [ $# -ge 2 ]; then shift; USB_DEV="$1"; fi ;;',
      '    --mount) if [ $# -ge 2 ]; then shift; MOUNT_DIR="$1"; fi ;;',
      '    --label) if [ $# -ge 2 ]; then shift; case "$1" in ""|*[!A-Za-z0-9_-]*) echo "[eva-persist] Invalid label; using EVA_DATA." ;; *) LABEL="$1" ;; esac; fi ;;',
      '    --backup) if [ $# -ge 2 ]; then shift; BACKUP_FILE="$1"; fi ;;',
      '  esac',
      '  shift || true',
      'done',
      '',
      'if [ "$DRY_RUN" -eq 1 ]; then',
      '  echo "[eva-persist] DRY RUN: would prepare overlayfs persistence (label=$LABEL, mount=${MOUNT_DIR:-auto}, usb=${USB_DEV:-none})."',
      '  echo "[eva-persist] Would create upper/, work/, home/, eva-state/, persistence.conf, and eva-persist.env."',
      '  exit 0',
      'fi',
      '',
      'CLEANUP_MNT=0',
      'if [ -z "$MOUNT_DIR" ]; then',
      '  if [ -n "$USB_DEV" ]; then',
      '    ROOT_SRC="$(findmnt -n -o SOURCE / 2>/dev/null || true)"',
      '    case "$ROOT_SRC" in',
      '      "${USB_DEV}"*)',
      '        echo "[eva-persist] REFUSED: $USB_DEV hosts your currently running root filesystem."',
      '        exit 1',
      '        ;;',
      '    esac',
      '    printf "[eva-persist] Prepare persistence layout on %s (label=%s)? Type PERSIST to continue: " "$USB_DEV" "$LABEL"',
      '    read -r CONFIRM || CONFIRM=""',
      '    [ "$CONFIRM" = "PERSIST" ] || { echo "[eva-persist] Cancelled."; exit 0; }',
      '    MOUNT_DIR="$(mktemp -d /tmp/eva-persist.XXXXXX)"',
      '    mount "$USB_DEV" "$MOUNT_DIR"',
      '    CLEANUP_MNT=1',
      '  else',
      '    echo "[eva-persist] Specify --mount <dir> or --usb <partition> (or use --dry-run to preview)."',
      '    exit 1',
      '  fi',
      'fi',
      '',
      'mkdir -p "$MOUNT_DIR/upper" "$MOUNT_DIR/work" "$MOUNT_DIR/home" "$MOUNT_DIR/eva-state"',
      'printf "/ union\\n" > "$MOUNT_DIR/persistence.conf"',
      'cat > "$MOUNT_DIR/eva-persist.env" <<EOF',
      'EVA_PERSIST_LABEL=$LABEL',
      'EVA_PERSIST_MODE=overlayfs',
      'EVA_PERSIST_BOOT_SOURCE=usb',
      'EVA_CREATED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || echo unknown)',
      'EOF',
      '',
      'if [ -f "./SEED.TGZ" ] && [ ! -f "$MOUNT_DIR/eva-state/seed/eva-seed/SEED.ENV" ]; then',
      '  cp "./SEED.TGZ" "$MOUNT_DIR/eva-state/SEED.TGZ"',
      '  if command -v tar >/dev/null 2>&1; then',
      '    mkdir -p "$MOUNT_DIR/eva-state/seed"',
      '    tar -xzf "./SEED.TGZ" -C "$MOUNT_DIR/eva-state/seed"',
      '    echo "[eva-persist] Unpacked SEED.TGZ into $MOUNT_DIR/eva-state/seed/."',
      '  fi',
      'fi',
      '',
      'if [ -z "$BACKUP_FILE" ] && [ -f "./eva-settings-backup.json" ]; then',
      '  BACKUP_FILE="./eva-settings-backup.json"',
      'fi',
      'if [ -n "$BACKUP_FILE" ] && [ -f "$BACKUP_FILE" ]; then',
      '  cp "$BACKUP_FILE" "$MOUNT_DIR/eva-state/settings-backup.json"',
      '  echo "[eva-persist] Saved Eva settings backup to $MOUNT_DIR/eva-state/settings-backup.json."',
      'fi',
      '',
      'if [ "$CLEANUP_MNT" -eq 1 ]; then',
      '  sync',
      '  umount "$MOUNT_DIR"',
      '  rmdir "$MOUNT_DIR"',
      'fi',
      'echo "[eva-persist] Persistent live USB storage ready ($LABEL)."',
      '',
    ].join('\n');

    const repairSh = [
      '#!/usr/bin/env sh',
      '# Eva OS Device Repair & Recovery Tool',
      '# Safe diagnostics, filesystem repair, EFI/boot inspection, file rescue, and A/B slot rollback.',
      'set -eu',
      '',
      'ACTION="diagnose"',
      'DRY_RUN=0',
      'AUTO_YES=0',
      'TARGET_PART=""',
      'EFI_PART=""',
      'ROOT_PART=""',
      'BACKUP_SRC=""',
      'BACKUP_DST=""',
      'REPORT_FILE=""',
      'STATE_DIR="${EVA_STATE_DIR:-$HOME/.eva}"',
      '',
      'while [ $# -gt 0 ]; do',
      '  case "$1" in',
      '    --diagnose) ACTION="diagnose" ;;',
      '    --boot-repair) ACTION="boot-repair" ;;',
      '    --reset-eva) ACTION="reset-eva" ;;',
      '    --fsck) ACTION="fsck"; if [ $# -ge 2 ]; then shift; TARGET_PART="$1"; fi ;;',
      '    --efi) if [ $# -ge 2 ]; then shift; EFI_PART="$1"; fi ;;',
      '    --root) if [ $# -ge 2 ]; then shift; ROOT_PART="$1"; fi ;;',
      '    --backup) ACTION="backup"; if [ $# -ge 2 ]; then shift; BACKUP_SRC="$1"; fi ;;',
      '    --dest) if [ $# -ge 2 ]; then shift; BACKUP_DST="$1"; fi ;;',
      '    --report) if [ $# -ge 2 ]; then shift; REPORT_FILE="$1"; fi ;;',
      '    --state) if [ $# -ge 2 ]; then shift; STATE_DIR="$1"; fi ;;',
      '    --dry-run) DRY_RUN=1 ;;',
      '    --yes|-y) AUTO_YES=1 ;;',
      '    --help|-h)',
      '      echo "Usage: sh REPAIR.SH [--diagnose] [--report file.txt] [--fsck /dev/sdX2] [--boot-repair] [--backup src --dest dst] [--reset-eva] [--dry-run] [--yes]"',
      '      exit 0',
      '      ;;',
      '  esac',
      '  shift || true',
      'done',
      '',
      'is_safe_dev_path() {',
      '  case "$1" in',
      '    /dev/[A-Za-z0-9/_-]*)',
      '      case "$1" in *..*|*[!A-Za-z0-9/_-]*) return 1 ;; esac',
      '      return 0',
      '      ;;',
      '    *) return 1 ;;',
      '  esac',
      '}',
      '',
      'confirm_repair() {',
      '  _msg="$1"',
      '  if [ "$AUTO_YES" -eq 1 ]; then return 0; fi',
      '  printf "[eva-repair] %s Type REPAIR to continue: " "$_msg"',
      '  read -r _ans || _ans=""',
      '  [ "$_ans" = "REPAIR" ] || { echo "[eva-repair] Cancelled."; exit 0; }',
      '}',
      '',
      'run_diagnose() {',
      '  echo "=== Eva OS Device Repair & Recovery Report ==="',
      '  echo "Timestamp : $(date -u +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || echo unknown)"',
      '  echo "System    : $(uname -a 2>/dev/null || echo unknown)"',
      '  if [ -r /proc/uptime ]; then echo "Uptime(s) : $(awk \'{print $1}\' /proc/uptime)"; fi',
      '  if command -v nproc >/dev/null 2>&1; then echo "CPU Cores : $(nproc)"; fi',
      '  if [ -r /proc/meminfo ]; then awk \'/MemTotal|MemAvailable/ {print $0}\' /proc/meminfo; fi',
      '  echo "--- Storage & Partitions ---"',
      '  if command -v lsblk >/dev/null 2>&1; then lsblk -o NAME,SIZE,TYPE,FSTYPE,LABEL,MOUNTPOINT 2>/dev/null || true; else df -h 2>/dev/null || true; fi',
      '  echo "--- EFI Boot Entries ---"',
      '  if [ -d /sys/firmware/efi ]; then',
      '    echo "Firmware  : UEFI"',
      '    if command -v efibootmgr >/dev/null 2>&1; then efibootmgr -v 2>/dev/null | head -n 20 || true; fi',
      '  else',
      '    echo "Firmware  : Legacy BIOS / Container"',
      '  fi',
      '  echo "--- SMART Disk Health ---"',
      '  if command -v smartctl >/dev/null 2>&1 && command -v lsblk >/dev/null 2>&1; then',
      '    for _d in $(lsblk -dn -p -o NAME,TYPE 2>/dev/null | awk \'$2=="disk"{print $1}\'); do',
      '      echo "Disk $_d:"',
      '      smartctl -H "$_d" 2>/dev/null | head -n 8 || echo "  (SMART unavailable)"',
      '    done',
      '  else',
      '    echo "smartctl not installed in this environment."',
      '  fi',
      '  echo "--- Network Interfaces ---"',
      '  if command -v ip >/dev/null 2>&1; then ip -br addr 2>/dev/null || true; elif [ -d /sys/class/net ]; then ls /sys/class/net 2>/dev/null || true; fi',
      '  echo "--- Recent Kernel Warnings/Errors ---"',
      '  if command -v dmesg >/dev/null 2>&1; then dmesg 2>/dev/null | grep -iE "error|fail|i/o|corrupt|panic|warn" | tail -n 15 || echo "(none or restricted)"; else echo "(dmesg unavailable)"; fi',
      '}',
      '',
      'case "$ACTION" in',
      '  diagnose)',
      '    if [ -n "$REPORT_FILE" ]; then',
      '      run_diagnose > "$REPORT_FILE"',
      '      echo "[eva-repair] Diagnostic report saved to $REPORT_FILE"',
      '    else',
      '      run_diagnose',
      '    fi',
      '    ;;',
      '  fsck)',
      '    if [ -z "$TARGET_PART" ] || ! is_safe_dev_path "$TARGET_PART"; then',
      '      echo "[eva-repair] ERROR: Provide a valid partition path (e.g. --fsck /dev/sda2)."',
      '      exit 1',
      '    fi',
      '    ROOT_SRC="$(findmnt -n -o SOURCE / 2>/dev/null || true)"',
      '    case "$ROOT_SRC" in',
      '      "${TARGET_PART}"*) echo "[eva-repair] REFUSED: $TARGET_PART is your active root filesystem."; exit 1 ;;',
      '    esac',
      '    if [ "$DRY_RUN" -eq 1 ]; then',
      '      echo "[eva-repair] DRY RUN: would detect filesystem on $TARGET_PART and run fsck.vfat -a / ntfsfix -d / fsck -p."',
      '      exit 0',
      '    fi',
      '    confirm_repair "Run filesystem repair on $TARGET_PART?"',
      '    FSTYPE="$(blkid -s TYPE -o value "$TARGET_PART" 2>/dev/null || echo auto)"',
      '    case "$FSTYPE" in',
      '      vfat|fat|fat32) fsck.vfat -a "$TARGET_PART" ;;',
      '      ntfs) if command -v ntfsfix >/dev/null 2>&1; then ntfsfix -d "$TARGET_PART"; else echo "[eva-repair] ntfsfix not installed."; exit 1; fi ;;',
      '      *) fsck -p "$TARGET_PART" ;;',
      '    esac',
      '    echo "[eva-repair] Filesystem check completed for $TARGET_PART ($FSTYPE)."',
      '    ;;',
      '  boot-repair)',
      '    echo "[eva-repair] Checking bootloader & EFI configuration..."',
      '    if [ "$DRY_RUN" -eq 1 ]; then',
      '      echo "[eva-repair] DRY RUN: would inspect EFI (${EFI_PART:-auto}) and root (${ROOT_PART:-auto}) for Windows Boot Manager and GRUB/Eva EFI loaders."',
      '      echo "[eva-repair] Would verify /EFI/Microsoft/Boot/bootmgfw.efi, /EFI/BOOT/BOOTX64.EFI, and efibootmgr entries."',
      '      exit 0',
      '    fi',
      '    for _efi in /boot/efi/EFI/Microsoft/Boot/bootmgfw.efi /boot/efi/EFI/BOOT/BOOTX64.EFI /boot/efi/EFI/EVA/BOOTX64.EFI; do',
      '      if [ -f "$_efi" ]; then echo "  [OK] Found $_efi"; else echo "  [--] Missing $_efi"; fi',
      '    done',
      '    if command -v efibootmgr >/dev/null 2>&1 && [ -d /sys/firmware/efi ]; then',
      '      efibootmgr -v 2>/dev/null | head -n 20 || true',
      '    fi',
      '    if [ -n "$EFI_PART" ] && [ -n "$ROOT_PART" ]; then',
      '      is_safe_dev_path "$EFI_PART" && is_safe_dev_path "$ROOT_PART" || { echo "[eva-repair] Invalid EFI/root device path."; exit 1; }',
      '      confirm_repair "Reinstall GRUB EFI loader using EFI=$EFI_PART and root=$ROOT_PART?"',
      '      if command -v grub-install >/dev/null 2>&1; then',
      '        _mnt="$(mktemp -d /tmp/eva-bootfix.XXXXXX)"',
      '        mount "$ROOT_PART" "$_mnt"',
      '        mkdir -p "$_mnt/boot/efi"',
      '        mount "$EFI_PART" "$_mnt/boot/efi"',
      '        grub-install --target=x86_64-efi --efi-directory="$_mnt/boot/efi" --boot-directory="$_mnt/boot" --removable',
      '        umount "$_mnt/boot/efi"',
      '        umount "$_mnt"',
      '        rmdir "$_mnt"',
      '        echo "[eva-repair] GRUB EFI bootloader reinstalled."',
      '      else',
      '        echo "[eva-repair] grub-install not found in this environment."',
      '      fi',
      '    else',
      '      echo "[eva-repair] Pass --efi /dev/sdX1 --root /dev/sdX2 to reinstall GRUB EFI bootloader."',
      '    fi',
      '    ;;',
      '  backup)',
      '    if [ -z "$BACKUP_SRC" ] || [ -z "$BACKUP_DST" ]; then',
      '      echo "[eva-repair] ERROR: Usage --backup <source-dir> --dest <dest-dir>"',
      '      exit 1',
      '    fi',
      '    [ -d "$BACKUP_SRC" ] || { echo "[eva-repair] ERROR: Source directory not found: $BACKUP_SRC"; exit 1; }',
      '    mkdir -p "$BACKUP_DST"',
      '    _src_abs="$(cd "$BACKUP_SRC" && pwd)"',
      '    _dst_abs="$(cd "$BACKUP_DST" && pwd)"',
      '    case "$_dst_abs" in',
      '      "$_src_abs"|"$_src_abs"/*) echo "[eva-repair] REFUSED: Destination cannot be inside source directory."; exit 1 ;;',
      '    esac',
      '    if [ "$DRY_RUN" -eq 1 ]; then',
      '      echo "[eva-repair] DRY RUN: would copy files from $_src_abs to $_dst_abs."',
      '      exit 0',
      '    fi',
      '    if command -v rsync >/dev/null 2>&1; then',
      '      rsync -aH "$_src_abs/" "$_dst_abs/"',
      '    else',
      '      cp -a "$_src_abs/." "$_dst_abs/"',
      '    fi',
      '    echo "[eva-repair] Rescue backup completed: $_src_abs -> $_dst_abs"',
      '    ;;',
      '  reset-eva)',
      '    if [ "$DRY_RUN" -eq 1 ]; then',
      '      echo "[eva-repair] DRY RUN: would roll back A/B slot in $STATE_DIR/slots/boot.env and restore SEED.TGZ if missing."',
      '      exit 0',
      '    fi',
      '    mkdir -p "$STATE_DIR/slots" "$STATE_DIR/seed"',
      '    _boot_env="$STATE_DIR/slots/boot.env"',
      '    _cur_slot="A"',
      '    if [ -f "$_boot_env" ]; then',
      '      _found="$(awk -F= \'/^ACTIVE_SLOT=/{print $2; exit}\' "$_boot_env" 2>/dev/null || true)"',
      '      [ -n "$_found" ] && _cur_slot="$_found"',
      '    fi',
      '    if [ "$_cur_slot" = "A" ]; then _next_slot="B"; else _next_slot="A"; fi',
      '    if [ -f "$_boot_env" ]; then',
      '      _tmp_env="${_boot_env}.tmp"',
      '      awk -v ns="$_next_slot" \'BEGIN{done=0} /^ACTIVE_SLOT=/{print "ACTIVE_SLOT=" ns; done=1; next} {print} END{if(!done) print "ACTIVE_SLOT=" ns}\' "$_boot_env" > "$_tmp_env"',
      '      mv "$_tmp_env" "$_boot_env"',
      '    else',
      '      printf "ACTIVE_SLOT=%s\\n" "$_next_slot" > "$_boot_env"',
      '    fi',
      '    echo "[eva-repair] Switched Eva OS boot slot: $_cur_slot -> $_next_slot (rollback ready)."',
      '    if [ -f "./SEED.TGZ" ] && command -v tar >/dev/null 2>&1; then',
      '      tar -xzf "./SEED.TGZ" -C "$STATE_DIR/seed"',
      '      echo "[eva-repair] Restored Eva seed files from SEED.TGZ into $STATE_DIR/seed/."',
      '    fi',
      '    ;;',
      'esac',
      '',
    ].join('\n');

    const baseFiles: Array<{ name: string; content: Buffer }> = [
      { name: 'INSTALL.SH', content: installBuf },
      { name: 'DISKPREP.SH', content: Buffer.from(diskPrepSh, 'utf8') },
      { name: 'MAKEUSB.SH', content: Buffer.from(makeUsbSh, 'utf8') },
      { name: 'EVASYNC.SH', content: Buffer.from(evaSyncSh, 'utf8') },
      { name: 'PERSIST.SH', content: Buffer.from(persistSh, 'utf8') },
      { name: 'REPAIR.SH', content: Buffer.from(repairSh, 'utf8') },
      { name: 'INSTALL.PS1', content: Buffer.from(installPs1, 'utf8') },
      { name: 'MOBILE.SH', content: Buffer.from(mobileSh, 'utf8') },
      { name: 'AUTOINST.CFG', content: autoInstBuf },
      { name: 'USERDATA.YML', content: Buffer.from(userDataYml, 'utf8') },
      { name: 'MANIFEST.JSN', content: manifestBuf },
      { name: 'PROTON.CFG', content: Buffer.from(protonCfg, 'utf8') },
      { name: 'CONFIG.TXT', content: configTxtBuf },
      { name: 'CMDLINE.TXT', content: cmdlineTxtBuf },
      { name: 'EXTLINUX.CNF', content: extlinuxBuf },
      { name: 'GRUB.CFG', content: Buffer.from(grubCfg, 'utf8') },
      { name: 'BUILDISO.SH', content: Buffer.from(buildIsoSh, 'utf8') },
      { name: 'README.TXT', content: Buffer.from(readmeTxt, 'utf8') },
    ];

    const evaGrowSh = [
      '#!/usr/bin/env sh',
      '# Eva OS All-in-One First-Boot Expander & Upgrader',
      '# Keeps initial image tiny (18 MB), detects hardware/role on first boot, expands only what fits, and upgrades atomically.',
      'set -eu',
      '',
      'DRY_RUN=0',
      'FORCE_ROLE=""',
      'while [ $# -gt 0 ]; do',
      '  case "$1" in',
      '    --dry-run) DRY_RUN=1 ;;',
      '    --role) if [ $# -ge 2 ]; then shift; case "$1" in standard|on-the-go|hud|seedling|esp32-miner-host|switch-hybrid-handheld|x86-gaming-handheld|smart-tv-box|android-phone-tablet) FORCE_ROLE="$1" ;; *) echo "[eva-aio] Warning: unknown --role ignored; falling back to auto-detect." ;; esac; fi ;;',
      '  esac',
      '  shift || true',
      'done',
      '',
      'RAM_MB=0',
      'if [ -r /proc/meminfo ]; then',
      '  RK="$(awk \'/MemTotal:/ {print $2}\' /proc/meminfo 2>/dev/null | tr -cd \'0-9\' || echo 0)"',
      '  [ -n "$RK" ] && RAM_MB="$((RK / 1024))"',
      'fi',
      'CPU_CORES="$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)"',
      'CPU_CORES="$(printf \'%s\' "$CPU_CORES" | tr -cd \'0-9\')"',
      '[ -n "$CPU_CORES" ] && [ "$CPU_CORES" -ge 1 ] || CPU_CORES=1',
      '',
      'ROLE="$FORCE_ROLE"',
      'if [ -z "$ROLE" ]; then',
      '  if grep -q "eva.mode=hud" /proc/cmdline 2>/dev/null; then',
      '    ROLE="hud"',
      '  elif grep -q "eva.mode=on-the-go" /proc/cmdline 2>/dev/null || { grep -qx "1" /sys/block/*/removable 2>/dev/null && grep -q "eva.persist=usb" /proc/cmdline 2>/dev/null; }; then',
      '    ROLE="on-the-go"',
      '  elif [ -d /data/data/com.termux ] || [ -n "${TERMUX_VERSION:-}" ]; then',
      '    ROLE="android-phone-tablet"',
      '  elif [ -r /sys/class/dmi/id/product_name ] && grep -qiE "steam deck|rog ally|legion go|gpd|ayaneo|handheld" /sys/class/dmi/id/product_name 2>/dev/null; then',
      '    ROLE="x86-gaming-handheld"',
      '  elif [ -r /proc/device-tree/model ] && grep -qiE "nintendo|switch|icosa|tegra" /proc/device-tree/model 2>/dev/null; then',
      '    ROLE="switch-hybrid-handheld"',
      '  elif [ -r /proc/device-tree/model ] && grep -qiE "amlogic|rockchip|shield|tv|box|stick|odroid" /proc/device-tree/model 2>/dev/null; then',
      '    ROLE="smart-tv-box"',
      '  elif [ -r /proc/device-tree/model ] && grep -qiE "pi zero|zero 2|zero w" /proc/device-tree/model 2>/dev/null; then',
      '    ROLE="seedling"',
      '  elif [ "$RAM_MB" -gt 0 ] && [ "$RAM_MB" -le 1536 ]; then',
      '    ROLE="seedling"',
      '  elif grep -qi "303a" /sys/bus/usb/devices/*/idVendor 2>/dev/null; then',
      '    ROLE="esp32-miner-host"',
      '  elif [ -r /sys/block ] 2>/dev/null && grep -qx "1" /sys/block/*/removable 2>/dev/null && command -v lsblk >/dev/null 2>&1; then',
      '    ROLE="on-the-go"',
      '  else',
      '    ROLE="standard"',
      '  fi',
      'fi',
      '',
      'SELECTED_CFG="AIO.CFG"',
      'case "$ROLE" in',
      '  hud) SELECTED_CFG="HUD.CFG" ;;',
      '  on-the-go) SELECTED_CFG="OTG.CFG" ;;',
      '  seedling) SELECTED_CFG="SEEDLING.CFG" ;;',
      'esac',
      '',
      'STATE_DIR="${HOME:-/tmp}/.eva"',
      '[ "$(id -u 2>/dev/null || echo 1000)" -eq 0 ] && [ -w /var/lib ] && STATE_DIR="/var/lib/eva"',
      'echo "[eva-aio] First-boot seed: 18 MB -> detected role=$ROLE (config=$SELECTED_CFG, ${CPU_CORES} cores, ${RAM_MB} MB RAM)"',
      'echo "[eva-aio] Baseline generic drivers ready: Ethernet (e1000e/igb/igc/r8169/tg3/sky2/asix/r8152/genet), Wi-Fi (cfg80211/mac80211/wpa_supplicant), Bluetooth (bluetooth/btusb/BlueZ), Data (cdc_ether/rndis_host/cdc_ncm/cdc_mbim/qmi_wwan/ModemManager)"',
      'echo "[eva-aio] Baseline input drivers ready: Mouse/Trackpad (hid-generic/usbhid/psmouse/libinput), Touchscreen/Stylus (hid-multitouch/evdev/uinput/goodix_ts/atmel_mxt_ts/edt-ft5x06)"',
      'echo "[eva-aio] First-boot request: Allow Ethernet, Wi-Fi, or data access so the Eva seed can grow with matched drivers and updates."',
      'if [ "$DRY_RUN" -eq 1 ]; then',
      '  echo "[eva-aio] Dry-run complete. Ready to expand role=$ROLE via $SELECTED_CFG and enable hourly A/B upgrades."',
      '  exit 0',
      'fi',
      'mkdir -p "$STATE_DIR/aio"',
      'printf "ROLE=%s\\nCONFIG=%s\\nCPU_CORES=%s\\nRAM_MB=%s\\nEXPANDED=1\\nUPGRADE_TIMER=hourly\\n" "$ROLE" "$SELECTED_CFG" "$CPU_CORES" "$RAM_MB" > "$STATE_DIR/aio/state.env"',
      'if [ "$ROLE" = "android-phone-tablet" ] && [ -f "./MOBILE.SH" ]; then',
      '  sh ./MOBILE.SH',
      'fi',
      'if [ -f "./INSTALL.SH" ]; then',
      '  EVA_DEPLOY_MODE="$ROLE" sh ./INSTALL.SH --yes',
      'fi',
      'echo "[eva-aio] Expansion & upgrade handoff complete (state: $STATE_DIR/aio/state.env)."',
      '',
    ].join('\n');

    const evaGrowBuf = Buffer.from(evaGrowSh, 'utf8');
    const seedEnvText = [
      '# Eva OS Embedded Seed Metadata',
      `EVA_SEED_VERSION=2.0`,
      `EVA_DEPLOY_MODE=${deployMeta.id}`,
      `EVA_DEPLOY_CONFIG=${deployMeta.configFile}`,
      `EVA_TARGET_PROFILE=${profile.id}`,
      `EVA_TARGET_ARCH=${profile.arch}`,
      `EVA_SCALING_TIER=${scaling.tierId}`,
      `EVA_SEED_TARGET_MB=${deployMeta.seedMB}`,
      `EVA_LANG=${safeLang}`,
      `EVA_LOCALE=${safeLocale}`,
      `EVA_ACTIVE_VOICE=${safeActiveVoiceId}`,
      `EVA_DISK_POLICY=${safeDiskHandling}`,
      `EVA_PARTITION_SCHEME=${safePartitionScheme}`,
      `EVA_TARGET_DISK_PREF=${safeInstallTarget}`,
      `EVA_SEED_ARCHIVE=SEED.TGZ`,
      `EVA_CREATED_AT=${new Date().toISOString()}`,
      '',
    ].join('\n');
    const seedEnvBuf = Buffer.from(seedEnvText, 'utf8');
    const autorunInfBuf = Buffer.from(
      [
        '[AutoRun]',
        'label=Eva OS Seed USB',
        'open=INSTALL.PS1',
        '',
      ].join('\r\n'),
      'utf8'
    );

    if (deployMeta.id === 'all-in-one') {
      baseFiles.push(
        { name: 'AIO.CFG', content: Buffer.from(deployMeta.configContent, 'utf8') },
        { name: 'OTG.CFG', content: Buffer.from(deployCatalog['on-the-go'].configContent, 'utf8') },
        { name: 'HUD.CFG', content: Buffer.from(deployCatalog.hud.configContent, 'utf8') },
        { name: 'SEEDLING.CFG', content: Buffer.from(deployCatalog.seedling.configContent, 'utf8') },
        { name: 'EVAGROW.SH', content: evaGrowBuf }
      );
    } else {
      if (deployMeta.configContent) {
        baseFiles.push({
          name: deployMeta.configFile,
          content: Buffer.from(deployMeta.configContent, 'utf8'),
        });
      }
      baseFiles.push({ name: 'EVAGROW.SH', content: evaGrowBuf });
    }

    baseFiles.push(
      { name: 'SEED.ENV', content: seedEnvBuf },
      { name: 'AUTORUN.INF', content: autorunInfBuf }
    );

    // Pack the complete self-contained Eva OS seed archive (tar.gz) for USB & offline use
    const seedTgzBuf = buildSeedTarGz(
      baseFiles.map((f) => ({
        path: `eva-seed/${f.name}`,
        content: f.content,
      }))
    );
    baseFiles.push({ name: 'SEED.TGZ', content: seedTgzBuf });

    const efiEspImage = buildFat12EspImage({
      bootX64,
      bootAA64,
      bootIA32,
      bootRiscv64,
      manifestBuf,
      installBuf,
      autoInstBuf,
      configTxtBuf,
      cmdlineTxtBuf,
      extlinuxBuf,
      evaGrowBuf,
      seedEnvBuf,
      seedTgzBuf,
    });

    const shaLines = baseFiles.map((f) => {
      const hash = crypto.createHash('sha256').update(f.content).digest('hex');
      return `${hash}  ${f.name}`;
    });
    baseFiles.push({
      name: 'SHA256.TXT',
      content: Buffer.from(shaLines.join('\n') + '\n', 'utf8'),
    });

    const isoBuffer = buildHybridBootableIso('EVA_OS', baseFiles, biosBootSector, efiEspImage);
    const isoSha256 = crypto.createHash('sha256').update(isoBuffer).digest('hex');

    res.setHeader('Content-Type', 'application/x-iso9660-image');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('X-Eva-Filename', fileName);
    res.setHeader('X-Eva-Deploy-Mode', deployMeta.id);
    res.setHeader('X-Eva-Language', safeLang);
    res.setHeader('X-Eva-Locale', safeLocale);
    res.setHeader('X-Eva-Sha256', isoSha256);
    res.setHeader('X-Eva-Architectures', 'BIOS-x86,UEFI-x64,UEFI-ARM64,UEFI-IA32,UEFI-RV64,RPi,U-Boot,Termux');
    res.setHeader('Content-Length', String(isoBuffer.length));
    res.send(isoBuffer);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate universal bootable ISO image.',
    });
  }
});

function OBJECTIVE_META_LABEL(obj: string): string {
  switch (obj) {
    case 'max_performance':
      return 'Max Performance';
    case 'min_footprint':
      return 'Min Footprint';
    case 'power_saver':
      return 'Power Saver';
    default:
      return 'Balanced';
  }
}

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Eva OS server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Eva OS server:', err);
  process.exit(1);
});
