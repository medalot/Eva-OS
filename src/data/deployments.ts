import type { DeploymentMode } from '../types.ts';

export interface DeploymentProfileMeta {
  id: DeploymentMode;
  label: string;
  shortLabel: string;
  filePrefix: string;
  tagline: string;
  description: string;
  seedMB: number;
  configFile: string;
  persistence: string;
  uiShell: string;
  kernelFlags: string[];
  idealFor: string[];
  highlights: string[];
  imageUrl?: string;
}

export const DEPLOYMENT_MODES: DeploymentProfileMeta[] = [
  {
    id: 'all-in-one',
    label: 'All-in-One (Small Seed)',
    shortLabel: 'All-in-One',
    filePrefix: 'all-in-one',
    tagline: 'One tiny 18 MB image that boots anywhere, detects hardware, expands, and self-upgrades.',
    description:
      'Single unified download for every device. It keeps the initial seed small (18 MB), embeds tiny role configs for Standard, On-the-Go, HUD, Seedling, and ESP32 miner hosts, then expands only the drivers, UI shell, and apps matching this hardware after first boot.',
    seedMB: 18,
    configFile: 'AIO.CFG',
    persistence: 'Auto-selects A/B internal, USB overlayfs, or stage-1 sprout',
    uiShell: 'Auto-adapts (Desktop / Handheld / TV / Phone / HUD / Headless)',
    kernelFlags: [
      'eva.mode=all-in-one',
      'eva.expand=firstboot',
      'eva.autoupgrade=hourly',
      'eva.profile_detect=auto',
    ],
    idealFor: ['Everything', 'PC & Workstation', 'Pi / Switch / TV', 'USB / HUD / IoT'],
    highlights: [
      'One 18 MB image for all targets',
      'Expands only needed modules after first boot',
      'Upgrades continuously via atomic A/B slots',
    ],
  },
  {
    id: 'standard',
    label: 'Standard (Full OS)',
    shortLabel: 'Standard',
    filePrefix: 'universal',
    tagline: 'Full adaptive Mica desktop, server, and mobile install.',
    description:
      'Complete 42 MB seed that installs to internal storage, probes silicon, writes A/B update slots, and scales with RAM and CPU cores.',
    seedMB: 42,
    configFile: 'AUTOINST.CFG',
    persistence: 'Internal NVMe / eMMC / SSD (A/B slots)',
    uiShell: 'Adaptive Mica Desktop / Mobile / TV',
    kernelFlags: ['eva.mode=standard', 'eva.autoinstall=1'],
    idealFor: ['Desktop PC', 'Workstation', 'Raspberry Pi', 'Server'],
    highlights: ['A/B atomic self-updates', 'Full App Support & Eva Miner', 'Auto-scaling growth watchdog'],
  },
  {
    id: 'on-the-go',
    label: 'On-the-Go (Portable)',
    shortLabel: 'On-the-Go',
    filePrefix: 'on-the-go',
    tagline: 'Pocket USB-C / microSD OS with encrypted persistence.',
    description:
      'Boots directly off removable media on any PC, Pi, handheld, or TV without modifying the host drive. Auto-reprobes silicon on every boot and keeps your apps, settings, and Eva state in an encrypted overlay container.',
    seedMB: 42,
    configFile: 'OTG.CFG',
    persistence: 'LUKS2 overlayfs on USB/microSD (zero host writes)',
    uiShell: 'Pocket Mica Shell (auto-scales to host screen)',
    kernelFlags: ['eva.mode=on-the-go', 'eva.persistence=overlayfs', 'eva.host_touch=0', 'toram=auto'],
    idealFor: ['USB-C NVMe Stick', 'microSD Card', 'Travel Laptop', 'Borrowing a PC'],
    highlights: ['Leaves host disk untouched', 'Re-adapts drivers on every plug-in', 'Encrypted portable /home & keys'],
    imageUrl: '/src/assets/images/deploy_onthego_1797919688308.webp',
  },
  {
    id: 'hud',
    label: 'HUD (Head-Up Display)',
    shortLabel: 'HUD',
    filePrefix: 'hud',
    tagline: 'OLED-black, glanceable, voice-first visor & dashboard UI.',
    description:
      'Minimal low-latency Wayland compositor tailored for AR smart glasses, automotive/desk HUDs, robotics visors, and wall kiosks. Drops window chrome and background services to show only high-contrast live telemetry and Eva voice/prompt control.',
    seedMB: 28,
    configFile: 'HUD.CFG',
    persistence: 'Read-only root + compact state partition',
    uiShell: 'Eva Glanceable HUD (cage / transparent OLED)',
    kernelFlags: ['eva.mode=hud', 'eva.ui=glanceable', 'eva.voice=standby', 'vt.global_cursor_default=0'],
    idealFor: ['AR Smart Glasses', 'Car / Desk HUD', 'Robotics Visor', 'Minimal Kiosk'],
    highlights: ['High-contrast transparent layout', 'Sub-second wake & low watt draw', 'Voice-first Eva overlay'],
    imageUrl: '/src/assets/images/deploy_hud_1797919689414.webp',
  },
  {
    id: 'seedling',
    label: 'Seedling (Minimal Sprout)',
    shortLabel: 'Seedling',
    filePrefix: 'seedling',
    tagline: 'Tiny ~12 MB bootstrapper that self-sprouts on first link.',
    description:
      'Smallest possible Eva OS image designed to land on constrained SBCs, IoT gateways, cloud micro-VMs, or ESP32-adjacent hosts. Boots fast offline, queues hardware signatures, and automatically grows into the right OS tier once network access arrives.',
    seedMB: 12,
    configFile: 'SEEDLING.CFG',
    persistence: 'Stage-1 ramdisk → deferred A/B root expansion',
    uiShell: 'Headless serial / minimal web bootstrap',
    kernelFlags: ['eva.mode=seedling', 'eva.bootstrap=deferred', 'eva.grow=auto', 'console=ttyS0,115200'],
    idealFor: ['Tiny IoT / SBC', 'Cloud Micro-VM', 'Fleet Provisioning', 'ESP32 Host Bridge'],
    highlights: ['~12 MB stage-1 bootstrap image', 'Safe offline queue until Wi-Fi/LAN', 'Auto-expands into full Eva OS tier'],
    imageUrl: '/src/assets/images/deploy_seedling_1797919689277.webp',
  },
];

export const ALL_IN_ONE_STAGES = [
  {
    step: '01',
    title: 'Boot small',
    metric: '18 MB',
    detail: 'Single image with BIOS, x64/ARM64/IA32/RV64 UEFI, RPi, U-Boot, and Termux entry points.',
  },
  {
    step: '02',
    title: 'Detect role',
    metric: 'First boot',
    detail: 'Auto-picks Desktop, Portable USB, HUD, Handheld, TV Box, Seedling, or ESP32 Miner host.',
  },
  {
    step: '03',
    title: 'Expand only needed',
    metric: 'On-demand',
    detail: 'Pulls native GPU/NPU/chipset drivers, apps, and AI model size matching RAM & cores.',
  },
  {
    step: '04',
    title: 'Upgrade continuously',
    metric: 'A/B atomic',
    detail: 'Hourly OS delta, firmware (LVFS), and hardware-growth scaling with safe rollback.',
  },
] as const;

export function getDeploymentModeMeta(mode: DeploymentMode): DeploymentProfileMeta {
  return DEPLOYMENT_MODES.find((m) => m.id === mode) ?? DEPLOYMENT_MODES[0];
}
