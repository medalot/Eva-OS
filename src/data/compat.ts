import type { AppEcosystem, CompatRuntime, HardwareProfile } from '../types.ts';

export interface AppEcosystemMeta {
  id: AppEcosystem;
  label: string;
  formats: string[];
  supportLevel: 'Native' | 'Translated' | 'Containerized' | 'Experimental';
  summary: string;
  runnerHint: string;
}

export const APP_ECOSYSTEMS: AppEcosystemMeta[] = [
  {
    id: 'linux',
    label: 'Linux',
    formats: ['.flatpak', '.AppImage', '.snap', '.deb', '.rpm'],
    supportLevel: 'Native',
    summary: 'Sandboxed Flatpaks, portable AppImages, Snaps, and native distro packages via Distrobox.',
    runnerHint: 'Flatpak · AppImage · Distrobox',
  },
  {
    id: 'windows',
    label: 'Windows',
    formats: ['.exe', '.msi', '.bat'],
    supportLevel: 'Translated',
    summary: 'Win32/Win64 apps and DirectX games via Proton, Wine, DXVK, VKD3D, Box64/FEX, or WinApps KVM.',
    runnerHint: 'Proton · Wine · Winlator · WinApps',
  },
  {
    id: 'android',
    label: 'Android',
    formats: ['.apk', '.xapk'],
    supportLevel: 'Containerized',
    summary: 'Mobile apps running smoothly in Waydroid containers with multi-window desktop integration.',
    runnerHint: 'Waydroid · Binder/Ashmem',
  },
  {
    id: 'web',
    label: 'Web & PWA',
    formats: ['PWA', 'HTTPS', 'WebAssembly'],
    supportLevel: 'Native',
    summary: 'Installable web apps isolated inside Eva Secure Browser sandboxes with HTTPS-only shields.',
    runnerHint: 'Eva Web App Host',
  },
  {
    id: 'container',
    label: 'Containers',
    formats: ['OCI', 'Dockerfile', 'Compose'],
    supportLevel: 'Containerized',
    summary: 'Rootless Podman and Docker-compatible workloads for developer tools, servers, and AI stacks.',
    runnerHint: 'Podman · OCI Runtime',
  },
  {
    id: 'macos',
    label: 'macOS',
    formats: ['.dmg', '.app', 'Mach-O'],
    supportLevel: 'Experimental',
    summary: 'Best-effort CLI and early GUI translation via Darling on x86_64; hardware-limited on non-Apple silicon.',
    runnerHint: 'Darling (x86_64 experimental)',
  },
];

export const COMPAT_PRESET_APPS = [
  { name: 'DirectX 12 Game (AAA)', exe: 'game_dx12.exe', ecosystem: 'windows' as AppEcosystem, category: 'Gaming', preferredRunner: 'proton' },
  { name: 'Creative Suite Installer (.exe)', exe: 'studio_setup.exe', ecosystem: 'windows' as AppEcosystem, category: 'Creative', preferredRunner: 'bottles' },
  { name: 'Visual Studio Build Tools', exe: 'vs_buildtools.exe', ecosystem: 'windows' as AppEcosystem, category: 'Development', preferredRunner: 'winapps' },
  { name: 'GIMP / Blender (.flatpak)', exe: 'org.blender.Blender.flatpak', ecosystem: 'linux' as AppEcosystem, category: 'Creative', preferredRunner: 'flatpak' },
  { name: 'Obsidian / FreeCAD (.AppImage)', exe: 'Obsidian.AppImage', ecosystem: 'linux' as AppEcosystem, category: 'Productivity', preferredRunner: 'appimage' },
  { name: 'Ubuntu CLI Tool (.deb)', exe: 'package_amd64.deb', ecosystem: 'linux' as AppEcosystem, category: 'Development', preferredRunner: 'distrobox' },
  { name: 'Mobile Messaging / Utility (.apk)', exe: 'mobile_app.apk', ecosystem: 'android' as AppEcosystem, category: 'Mobile', preferredRunner: 'waydroid' },
  { name: 'Figma / Slack (Web PWA)', exe: 'app.manifest.json', ecosystem: 'web' as AppEcosystem, category: 'Web', preferredRunner: 'eva-pwa' },
  { name: 'Postgres / Redis (OCI Container)', exe: 'docker.io/library/postgres', ecosystem: 'container' as AppEcosystem, category: 'Server', preferredRunner: 'podman' },
  { name: 'macOS CLI Utility (.dmg)', exe: 'tool_darwin_x64.dmg', ecosystem: 'macos' as AppEcosystem, category: 'Utilities', preferredRunner: 'darling' },
  { name: 'Google Play Store / GMS', exe: 'com.android.vending.apk', ecosystem: 'android' as AppEcosystem, category: 'Google Mobile', preferredRunner: 'waydroid-gapps' },
  { name: 'Gmail / Maps / YouTube (Mobile)', exe: 'google-mobile-suite.apk', ecosystem: 'android' as AppEcosystem, category: 'Google Mobile', preferredRunner: 'waydroid-gapps' },
] as const;

export interface GoogleMobileApp {
  id: string;
  name: string;
  category: 'Store' | 'Communication' | 'Navigation' | 'Media' | 'Productivity' | 'Cloud';
  delivery: 'GAPPS' | 'PWA + GAPPS';
  sizeMB: number;
  url?: string;
  description: string;
  preinstalledMobile: boolean;
}

export const GOOGLE_MOBILE_APPS: GoogleMobileApp[] = [
  {
    id: 'g-play-store',
    name: 'Google Play Store',
    category: 'Store',
    delivery: 'GAPPS',
    sizeMB: 68,
    description: 'Android app store and auto-updates via Waydroid GAPPS container (Play Protect registration may be needed).',
    preinstalledMobile: true,
  },
  {
    id: 'g-gmail',
    name: 'Gmail',
    category: 'Communication',
    delivery: 'PWA + GAPPS',
    sizeMB: 42,
    url: 'https://mail.google.com',
    description: 'Email client with push notifications via microG/FCM or sandboxed mobile web app.',
    preinstalledMobile: true,
  },
  {
    id: 'g-maps',
    name: 'Google Maps',
    category: 'Navigation',
    delivery: 'PWA + GAPPS',
    sizeMB: 96,
    url: 'https://maps.google.com',
    description: 'Turn-by-turn maps, transit, and live traffic using mobile GPS/GNSS passthrough.',
    preinstalledMobile: true,
  },
  {
    id: 'g-youtube',
    name: 'YouTube',
    category: 'Media',
    delivery: 'PWA + GAPPS',
    sizeMB: 54,
    url: 'https://www.youtube.com',
    description: 'Hardware-accelerated AV1/VP9 video streaming on 120Hz phone and tablet displays.',
    preinstalledMobile: true,
  },
  {
    id: 'g-drive',
    name: 'Google Drive',
    category: 'Cloud',
    delivery: 'PWA + GAPPS',
    sizeMB: 38,
    url: 'https://drive.google.com',
    description: 'Cloud storage and document backup synced on unmetered Wi-Fi connections.',
    preinstalledMobile: true,
  },
  {
    id: 'g-photos',
    name: 'Google Photos',
    category: 'Media',
    delivery: 'PWA + GAPPS',
    sizeMB: 64,
    url: 'https://photos.google.com',
    description: 'Photo library, album sync, and camera roll backup with metered-data guard.',
    preinstalledMobile: true,
  },
  {
    id: 'g-calendar',
    name: 'Google Calendar',
    category: 'Productivity',
    delivery: 'PWA + GAPPS',
    sizeMB: 26,
    url: 'https://calendar.google.com',
    description: 'Shared calendars, agendas, and reminders integrated with mobile notifications.',
    preinstalledMobile: true,
  },
  {
    id: 'g-docs',
    name: 'Docs & Sheets',
    category: 'Productivity',
    delivery: 'PWA + GAPPS',
    sizeMB: 48,
    url: 'https://docs.google.com',
    description: 'Collaborative documents and spreadsheets optimized for touch and tablet split-screen.',
    preinstalledMobile: true,
  },
  {
    id: 'g-meet',
    name: 'Google Meet',
    category: 'Communication',
    delivery: 'PWA + GAPPS',
    sizeMB: 44,
    url: 'https://meet.google.com',
    description: 'Low-latency video calls with camera ISP and spatial audio routing.',
    preinstalledMobile: true,
  },
  {
    id: 'g-chrome',
    name: 'Google Chrome',
    category: 'Productivity',
    delivery: 'GAPPS',
    sizeMB: 112,
    description: 'Optional Android Chrome runtime alongside Eva Secure Browser for full Google Sync.',
    preinstalledMobile: false,
  },
  {
    id: 'g-keep',
    name: 'Google Keep',
    category: 'Productivity',
    delivery: 'PWA + GAPPS',
    sizeMB: 20,
    url: 'https://keep.google.com',
    description: 'Quick notes, voice memos, and checklists with active stylus support on tablets.',
    preinstalledMobile: true,
  },
  {
    id: 'g-contacts',
    name: 'Google Contacts',
    category: 'Communication',
    delivery: 'PWA + GAPPS',
    sizeMB: 18,
    url: 'https://contacts.google.com',
    description: 'Address book sync with Android container and dialer integration.',
    preinstalledMobile: true,
  },
];

export const INITIAL_COMPAT_RUNTIMES: CompatRuntime[] = [
  // Linux native & universal packages
  {
    id: 'flatpak',
    name: 'Flatpak (Flathub)',
    category: 'Linux Package',
    ecosystem: 'linux',
    formats: ['.flatpak', '.flatpakref'],
    version: '1.15.10',
    sizeMB: 62,
    ramOverheadMB: 14,
    installed: true,
    arches: ['x86_64', 'arm64', 'riscv64'],
    description: 'Sandboxed universal Linux desktop apps from Flathub with portal-based file, camera, and GPU permissions.',
    requires: [],
    envHint: 'flatpak install flathub <app-id>',
  },
  {
    id: 'appimage',
    name: 'AppImage Launcher & FUSE',
    category: 'Linux Portable',
    ecosystem: 'linux',
    formats: ['.AppImage'],
    version: '2.2.0',
    sizeMB: 18,
    ramOverheadMB: 6,
    installed: true,
    arches: ['x86_64', 'arm64'],
    description: 'Run single-file portable Linux executables directly with automatic desktop shortcut integration.',
    requires: [],
    envHint: 'chmod +x app.AppImage && ./app.AppImage',
  },
  {
    id: 'snapd',
    name: 'Snapd Runtime',
    category: 'Linux Package',
    ecosystem: 'linux',
    formats: ['.snap'],
    version: '2.66',
    sizeMB: 95,
    ramOverheadMB: 42,
    installed: false,
    arches: ['x86_64', 'arm64'],
    description: 'Support for Canonical Snap Store packages with AppArmor confinement and atomic channel updates.',
    requires: [],
    envHint: 'snap install <package>',
  },
  {
    id: 'distrobox',
    name: 'Distrobox (.deb / .rpm / AUR)',
    category: 'Linux Subsystem',
    ecosystem: 'linux',
    formats: ['.deb', '.rpm', '.pkg.tar.zst'],
    version: '1.8.0',
    sizeMB: 148,
    ramOverheadMB: 32,
    installed: false,
    arches: ['x86_64', 'arm64', 'riscv64'],
    description: 'Run Ubuntu, Debian, Fedora, or Arch packages natively inside Eva OS with shared home folder and GPU acceleration.',
    requires: ['podman'],
    envHint: 'distrobox create --image ubuntu:24.04',
  },

  // Web Apps & PWAs
  {
    id: 'eva-pwa',
    name: 'Eva Web App / PWA Host',
    category: 'Web Runtime',
    ecosystem: 'web',
    formats: ['PWA', 'manifest.json', 'WASM'],
    version: '3.2',
    sizeMB: 34,
    ramOverheadMB: 28,
    installed: true,
    arches: ['x86_64', 'arm64', 'riscv64'],
    description: 'Promotes HTTPS web apps and PWAs into isolated, taskbar-pinned desktop windows with strict referrer and sandbox shields.',
    requires: [],
    envHint: 'eva-pwa --https-only --sandbox <url>',
  },

  // Containers
  {
    id: 'podman',
    name: 'Podman / OCI Engine',
    category: 'Container Engine',
    ecosystem: 'container',
    formats: ['OCI', 'Dockerfile', 'Compose'],
    version: '5.3.1',
    sizeMB: 112,
    ramOverheadMB: 30,
    installed: false,
    arches: ['x86_64', 'arm64', 'riscv64'],
    description: 'Daemonless, rootless Docker-compatible container engine for developer tooling, databases, and self-hosted services.',
    requires: [],
    envHint: 'podman run --rm -it <image>',
  },

  // Android
  {
    id: 'waydroid',
    name: 'Waydroid (Android Apps)',
    category: 'Mobile Layer',
    ecosystem: 'android',
    formats: ['.apk', '.xapk'],
    version: '1.4.3',
    sizeMB: 360,
    ramOverheadMB: 180,
    installed: false,
    arches: ['arm64', 'x86_64'],
    description: 'Containerized Android runtime for running mobile APKs smoothly alongside Linux, Windows, and web apps on phones, tablets, and PCs.',
    requires: [],
    envHint: 'WAYDROID_MULTI_WINDOWS=1 waydroid app install app.apk',
  },
  {
    id: 'waydroid-gapps',
    name: 'Google Apps & Play Services (GAPPS)',
    category: 'Google Mobile Suite',
    ecosystem: 'android',
    formats: ['Play Store', 'GMS', '.apk'],
    version: '14-GAPPS',
    sizeMB: 480,
    ramOverheadMB: 210,
    installed: false,
    arches: ['arm64', 'x86_64'],
    description: 'Bundles Google Play Store, GMS, Gmail, Maps, YouTube, Drive, Photos, Calendar, Docs, and Meet for phone and tablet builds.',
    requires: ['waydroid'],
    envHint: 'waydroid init -s GAPPS -f',
  },
  {
    id: 'microg',
    name: 'microG Services Core (Open GMS)',
    category: 'Lightweight GMS',
    ecosystem: 'android',
    formats: ['FCM Push', 'Maps API', 'GMS'],
    version: '0.3.5',
    sizeMB: 46,
    ramOverheadMB: 28,
    installed: false,
    arches: ['arm64', 'x86_64'],
    description: 'Battery-friendly open-source Play Services compatibility layer providing push notifications, Maps API, and sign-in with minimal RAM overhead.',
    requires: ['waydroid'],
    envHint: 'MICROG_SIG_SPOOF=1',
  },

  // Windows compatibility layers
  {
    id: 'proton',
    name: 'Proton (GE / Experimental)',
    category: 'Compatibility Layer',
    ecosystem: 'windows',
    formats: ['.exe', '.msi'],
    version: '9.0-4 GE',
    sizeMB: 410,
    ramOverheadMB: 64,
    installed: false,
    arches: ['x86_64', 'arm64'],
    description: 'Valve-based Wine distribution bundling DXVK, VKD3D-Proton, esync/fsync, and media fixes for Windows apps and games.',
    requires: ['wine'],
    envHint: 'PROTON_ENABLE_WAYLAND=1 PROTON_HIDE_NVIDIA_GPU=0',
  },
  {
    id: 'wine',
    name: 'Wine Staging',
    category: 'API Layer',
    ecosystem: 'windows',
    formats: ['.exe', '.msi', '.bat'],
    version: '9.22',
    sizeMB: 185,
    ramOverheadMB: 36,
    installed: true,
    arches: ['x86_64', 'arm64'],
    description: 'Core Win32 and Win64 API translation layer for running standard Windows desktop executables natively without a full VM.',
    requires: [],
    envHint: 'WINEDEBUG=-all WINEARCH=win64',
  },
  {
    id: 'dxvk',
    name: 'DXVK',
    category: 'Graphics Translation',
    ecosystem: 'windows',
    formats: ['D3D8–11'],
    version: '2.5.1',
    sizeMB: 28,
    ramOverheadMB: 18,
    installed: false,
    arches: ['x86_64', 'arm64'],
    description: 'Translates Direct3D 8, 9, 10, and 11 calls to low-overhead Vulkan commands for smooth GPU acceleration.',
    requires: ['wine'],
    envHint: 'DXVK_ASYNC=1 DXVK_HUD=0',
  },
  {
    id: 'vkd3d-proton',
    name: 'VKD3D-Proton',
    category: 'Graphics Translation',
    ecosystem: 'windows',
    formats: ['D3D12'],
    version: '2.14',
    sizeMB: 34,
    ramOverheadMB: 26,
    installed: false,
    arches: ['x86_64', 'arm64'],
    description: 'Direct3D 12 to Vulkan 1.3 translation layer powering modern Windows games and GPU-accelerated creative software.',
    requires: ['wine'],
    envHint: 'VKD3D_CONFIG=dxr11',
  },
  {
    id: 'box64',
    name: 'Box64',
    category: 'ISA Translator',
    ecosystem: 'windows',
    formats: ['x86_64→ARM64'],
    version: '0.3.2',
    sizeMB: 19,
    ramOverheadMB: 24,
    installed: false,
    arches: ['arm64'],
    description: 'Dynarec x86_64-to-ARM64 binary translator allowing SBCs, phones, and ARM desktops to execute x64 apps via Wine and Proton.',
    requires: [],
    envHint: 'BOX64_DYNAREC=1 BOX64_DYNAREC_STRONGMEM=1',
  },
  {
    id: 'fex-emu',
    name: 'FEX-Emu',
    category: 'ISA Translator',
    ecosystem: 'windows',
    formats: ['x86/x64→ARM64'],
    version: '2501',
    sizeMB: 142,
    ramOverheadMB: 52,
    installed: false,
    arches: ['arm64'],
    description: 'Fast user-mode x86/x86_64 emulator with thunked host Vulkan/OpenGL libraries for demanding ARM64 edge and workstation devices.',
    requires: [],
    envHint: 'FEX_TSOENABLED=1 FEX_MULTIBLOCK=1',
  },
  {
    id: 'bottles',
    name: 'Bottles',
    category: 'Prefix Manager',
    ecosystem: 'windows',
    formats: ['.exe', '.msi'],
    version: '51.17',
    sizeMB: 92,
    ramOverheadMB: 48,
    installed: false,
    arches: ['x86_64', 'arm64'],
    description: 'Isolated Windows prefix manager with one-click VC++, WebView2, fonts, and sandboxed executable launchers.',
    requires: ['wine'],
    envHint: 'BOTTLES_SANDBOX=1',
  },
  {
    id: 'lutris',
    name: 'Lutris',
    category: 'Launcher',
    ecosystem: 'windows',
    formats: ['.exe', 'Install Scripts'],
    version: '0.5.18',
    sizeMB: 78,
    ramOverheadMB: 44,
    installed: false,
    arches: ['x86_64', 'arm64'],
    description: 'Unified Windows installer and game library manager coordinating Proton, Wine, DXVK, and community install scripts.',
    requires: ['wine'],
    envHint: 'LUTRIS_SKIP_INIT=1',
  },
  {
    id: 'mono-dotnet',
    name: 'Wine Mono & .NET Desktop',
    category: 'Runtime Library',
    ecosystem: 'windows',
    formats: ['.NET', 'WPF'],
    version: '9.4.0',
    sizeMB: 64,
    ramOverheadMB: 22,
    installed: false,
    arches: ['x86_64', 'arm64'],
    description: 'Drop-in compatibility packages for .NET Framework, WPF, and C# Windows desktop applications.',
    requires: ['wine'],
    envHint: 'WINEDLLOVERRIDES="mscoree=n"',
  },
  {
    id: 'winlator',
    name: 'Winlator (Mobile Wine + Box64)',
    category: 'Mobile Runner',
    ecosystem: 'windows',
    formats: ['.exe', '.msi'],
    version: '8.0',
    sizeMB: 215,
    ramOverheadMB: 96,
    installed: false,
    arches: ['arm64'],
    description: 'Touch-friendly Wine + Box64 + Turnip Vulkan container built specifically for running Windows apps and games on phones and tablets.',
    requires: ['box64'],
    envHint: 'WINLATOR_GFX=turnip+dxvk TOUCH_CONTROLS=auto',
  },
  {
    id: 'winapps',
    name: 'WinApps (KVM + FreeRDP)',
    category: 'Seamless VM',
    ecosystem: 'windows',
    formats: ['.exe', '.msi', 'Office'],
    version: '2.1',
    sizeMB: 280,
    ramOverheadMB: 512,
    installed: false,
    arches: ['x86_64'],
    description: 'Runs full Windows 11 enterprise programs (Office, Adobe, Visual Studio) in seamless floating windows backed by KVM/QEMU.',
    requires: [],
    envHint: 'FREERDP_GFX=rfx WINAPPS_GPU_PASSTHROUGH=auto',
  },

  // macOS experimental translation
  {
    id: 'darling',
    name: 'Darling (macOS Layer · Experimental)',
    category: 'Experimental Layer',
    ecosystem: 'macos',
    formats: ['.dmg', '.app', 'Mach-O'],
    version: '0.1.2024',
    sizeMB: 310,
    ramOverheadMB: 120,
    installed: false,
    arches: ['x86_64'],
    description: 'Open-source Darwin/macOS translation layer supporting selected CLI tools and early Cocoa apps; Apple Silicon-only apps are not supported.',
    requires: [],
    envHint: 'darling shell',
  },
];

export function isMobileProfile(profile: HardwareProfile): boolean {
  const text = `${profile.tierLabel} ${profile.formFactor} ${profile.name}`.toLowerCase();
  return (
    text.includes('phone') ||
    text.includes('tablet') ||
    text.includes('mobile') ||
    text.includes('switch') ||
    text.includes('tv box') ||
    text.includes('living room')
  );
}

export function isRuntimeRecommended(runtime: CompatRuntime, profile: HardwareProfile): boolean {
  const isArm = profile.arch === 'arm64';
  const isMobile = isMobileProfile(profile);
  const text = `${profile.tierLabel} ${profile.name}`.toLowerCase();
  const isPcHandheld = text.includes('x86 handheld') || text.includes('pc gaming handheld');
  const isTv = text.includes('tv');
  const isServer = profile.ramGB >= 64 || profile.cpuCores >= 24;

  if (isTv) {
    return ['flatpak', 'eva-pwa', 'waydroid', 'waydroid-gapps', 'microg'].includes(runtime.id);
  }
  if (isPcHandheld) {
    return ['flatpak', 'appimage', 'eva-pwa', 'proton', 'wine', 'dxvk', 'vkd3d-proton', 'lutris', 'bottles'].includes(runtime.id);
  }
  if (isMobile) {
    return ['flatpak', 'eva-pwa', 'waydroid', 'waydroid-gapps', 'microg', 'wine', 'box64', 'dxvk', 'winlator'].includes(runtime.id);
  }
  if (isArm) {
    return ['flatpak', 'appimage', 'eva-pwa', 'wine', 'box64', 'dxvk', 'mono-dotnet'].includes(runtime.id);
  }
  if (isServer) {
    return ['flatpak', 'appimage', 'podman', 'distrobox', 'eva-pwa', 'proton', 'wine', 'vkd3d-proton', 'winapps'].includes(runtime.id);
  }
  return ['flatpak', 'appimage', 'eva-pwa', 'podman', 'proton', 'wine', 'dxvk', 'vkd3d-proton', 'bottles'].includes(runtime.id);
}

export function getCompatibilitySummary(runtime: CompatRuntime, profile: HardwareProfile): {
  status: 'native' | 'translated' | 'heavy' | 'unsupported';
  label: string;
} {
  const isMobile = isMobileProfile(profile);

  if (runtime.id === 'waydroid-gapps') {
    if (isMobile) return { status: 'native', label: 'Recommended (mobile)' };
    return { status: 'translated', label: 'Optional container' };
  }

  if (runtime.id === 'microg') {
    return isMobile
      ? { status: 'native', label: 'Low-battery GMS' }
      : { status: 'native', label: 'Supported' };
  }

  if (runtime.id === 'darling') {
    if (profile.arch !== 'x86_64') return { status: 'unsupported', label: 'x86_64 only' };
    return { status: 'heavy', label: 'Experimental (CLI)' };
  }

  if (runtime.id === 'flatpak' || runtime.id === 'appimage' || runtime.id === 'eva-pwa') {
    return { status: 'native', label: 'Native' };
  }

  if (runtime.id === 'podman' || runtime.id === 'distrobox') {
    if (profile.ramGB < 2) return { status: 'heavy', label: 'Needs ≥2 GB RAM' };
    return { status: 'native', label: 'Native OCI' };
  }

  if (runtime.id === 'winlator') {
    if (profile.arch === 'arm64' && isMobile) return { status: 'native', label: 'Best for mobile' };
    if (profile.arch === 'arm64') return { status: 'native', label: 'ARM64 compatible' };
    return { status: 'unsupported', label: 'ARM64 mobile only' };
  }

  if (runtime.id === 'waydroid') {
    return isMobile
      ? { status: 'native', label: 'Optimal match' }
      : { status: 'native', label: 'Supported' };
  }

  if (!runtime.arches.includes(profile.arch) && profile.arch !== 'x86_64') {
    if (runtime.id === 'winapps' && profile.arch === 'arm64') {
      return { status: 'heavy', label: isMobile ? 'Too heavy for battery' : 'Slow on SBC' };
    }
    return { status: 'unsupported', label: `Needs ${runtime.arches.join('/')}` };
  }
  if (runtime.id === 'box64' || runtime.id === 'fex-emu') {
    return profile.arch === 'arm64'
      ? { status: 'native', label: 'ARM64 required' }
      : { status: 'unsupported', label: 'ARM64 only' };
  }
  if (runtime.id === 'winapps' && profile.ramGB < 12) {
    return { status: 'heavy', label: 'Needs ≥12 GB RAM' };
  }
  if (profile.arch === 'arm64' && (runtime.id === 'proton' || runtime.id === 'vkd3d-proton')) {
    return { status: 'translated', label: 'Via Box64/FEX' };
  }
  if (runtime.ecosystem === 'windows') {
    return { status: 'translated', label: 'Translated' };
  }
  return { status: 'native', label: 'Optimal match' };
}
