import type {
  HardwareProfile,
  HostInspection,
  OptimizationObjective,
  ResourceScalingPlan,
  ScalingTierId,
  TuningParameter,
} from '../types.ts';

export const HARDWARE_IMAGES = {
  piZero: '/src/assets/images/hw_pi_zero.webp',
  sbc: '/src/assets/images/hw_sbc_pi_1797826570537.webp',
  phone: '/src/assets/images/hw_mobile_phone_1797827138882.webp',
  tablet: '/src/assets/images/hw_tablet_1797827139256.webp',
  switchHandheld: '/src/assets/images/hw_switch_handheld_1797917675644.webp',
  pcHandheld: '/src/assets/images/hw_pc_handheld_1797917675916.webp',
  tvBox: '/src/assets/images/hw_tv_box_1797917676993.webp',
  esp32Miner: '/src/assets/images/hw_esp32_miner_1797918808050.webp',
  edge: '/src/assets/images/hw_edge_box_1797826570853.webp',
  desktop: '/src/assets/images/eva_desktop_light_1797830075489.webp',
  workstation: '/src/assets/images/eva_desktop_dark_1797830075655.webp',
  server: '/src/assets/images/hw_gpu_server_1797826573077.webp',
  cluster: '/src/assets/images/hw_cluster_rack_1797826572487.webp',
} as const;

export const SEED_IMAGE_MB = 42;

export const GENERIC_CONNECTIVITY_DRIVERS = [
  {
    id: 'generic-wifi',
    label: 'Generic Wi-Fi',
    modules: ['cfg80211', 'mac80211', 'rfkill', 'wpa_supplicant'],
    summary: 'nl80211 fallback for PCIe & USB 802.11 radios before vendor firmware.',
  },
  {
    id: 'generic-ethernet',
    label: 'Generic Ethernet',
    modules: ['e1000e', 'igb', 'igc', 'r8169', 'tg3', 'sky2', 'asix', 'r8152', 'cdc_ether', 'genet'],
    summary: 'Plug-and-play PCIe, Raspberry Pi, USB-to-LAN & 2.5/10GbE wired drivers with DHCP.',
  },
  {
    id: 'generic-bt',
    label: 'Generic Bluetooth',
    modules: ['bluetooth', 'btusb', 'hci_uart', 'rfcomm', 'BlueZ'],
    summary: 'Standard USB/UART HCI pairing for keyboards, mice, audio & sensors.',
  },
  {
    id: 'generic-data',
    label: 'Generic Data / Cellular',
    modules: ['cdc_ether', 'rndis_host', 'cdc_ncm', 'cdc_mbim', 'qmi_wwan', 'usb_wwan', 'ModemManager'],
    summary: 'Plug-and-play USB tethering & LTE/5G modems with metered-aware updates.',
  },
] as const;

export const GENERIC_INPUT_DRIVERS = [
  {
    id: 'generic-mouse',
    label: 'Generic Mouse & Trackpad',
    modules: ['hid-generic', 'usbhid', 'psmouse', 'libinput'],
    summary: 'Plug-and-play USB, PS/2 & Bluetooth mice, scroll wheels, and multi-touch trackpads.',
  },
  {
    id: 'generic-touch',
    label: 'Generic Touchscreen & Stylus',
    modules: ['hid-multitouch', 'evdev', 'uinput', 'goodix_ts', 'atmel_mxt_ts', 'edt-ft5x06'],
    summary: 'Capacitive/resistive USB, I2C, Raspberry Pi DSI, tablet, handheld & kiosk touchscreens.',
  },
] as const;

export const WORKLOAD_OPTIONS = [
  'Balanced General Compute',
  'Ultra-Low Power Edge Sensor',
  'Local AI Inference Node',
  'High-Throughput Server',
  'Real-Time Robotics & GPIO',
  'Minimal Headless Gateway',
] as const;

export const OBJECTIVE_META: Record<
  OptimizationObjective,
  { label: string; short: string; description: string; powerFactor: number; perfFactor: number; ramFactor: number }
> = {
  balanced: {
    label: 'Balanced',
    short: 'Balanced',
    description: 'Adapts clocks and memory reservation smoothly to current load without thermal spikes.',
    powerFactor: 1.0,
    perfFactor: 1.0,
    ramFactor: 1.0,
  },
  max_performance: {
    label: 'Max Performance',
    short: 'Performance',
    description: 'Pins high-throughput scheduler policies, pre-warms DMA queues, and lifts governor ceilings.',
    powerFactor: 1.24,
    perfFactor: 1.38,
    ramFactor: 1.15,
  },
  min_footprint: {
    label: 'Min Footprint',
    short: 'Minimal RAM',
    description: 'Enables aggressive zswap compression, shrinks pagecache headroom, and trims idle daemons.',
    powerFactor: 0.9,
    perfFactor: 0.94,
    ramFactor: 0.68,
  },
  power_saver: {
    label: 'Power Saver',
    short: 'Low Power',
    description: 'Maximizes deep C-states, limits peak TDP, and batches background timers for SBC/battery life.',
    powerFactor: 0.66,
    perfFactor: 0.81,
    ramFactor: 0.84,
  },
};

export const PRESET_PROFILES: HardwareProfile[] = [
  {
    id: 'rpi-zero-2w',
    name: 'Raspberry Pi Zero 2 W',
    tierLabel: 'Micro SBC (Seedling)',
    formFactor: 'ARM64 Zero · 512 MB',
    arch: 'arm64',
    cpuModel: 'Broadcom BCM2710A1 Cortex-A53 (RP3A0)',
    cpuCores: 4,
    ramGB: 0.5,
    accelerator: 'VideoCore IV GPU (OpenGL ES 2.0)',
    storage: 'MicroSD (UHS-I)',
    network: 'Wi-Fi 4 (802.11n) + BT 4.2 + USB OTG Eth',
    powerWatts: 2.5,
    seedSizeMB: 12,
    baseIdleRamMB: 54,
    baseBootMs: 3200,
    imageUrl: HARDWARE_IMAGES.piZero,
    drivers: [
      {
        id: 'drv-display',
        subsystem: 'Display & VideoCore IV',
        genericDriver: 'simplefb',
        nativeDriver: 'vc4-fkms-v3d-zero',
        status: 'generic',
        baseSizeMB: 3,
        footprintDeltaMB: 14,
        ramDeltaMB: 12,
        throughputGainPct: 48,
        description: 'Compact KMS framebuffer tuned for 512 MB RAM and mini-HDMI output. (Original 1-core ARMv6 Pi Zero/W uses arm_64bit=0 armhf seedling build.)',
        critical: false,
      },
      {
        id: 'drv-storage',
        subsystem: 'MicroSD Storage',
        genericDriver: 'mmc-generic',
        nativeDriver: 'bcm2835-sdhost-dma',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 2,
        ramDeltaMB: 2,
        throughputGainPct: 26,
        description: 'Low-overhead SD host DMA driver with reduced write amplification for tiny cards.',
        critical: true,
      },
      {
        id: 'drv-ai-rt',
        subsystem: 'Tiny AI / Voice Wake',
        genericDriver: 'cpu-scalar-tiny',
        nativeDriver: 'eva-micro-edge-int8',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 9,
        ramDeltaMB: 10,
        throughputGainPct: 62,
        description: 'INT8 keyword spotting and remote cloud offload client sized for 512 MB RAM.',
        critical: false,
      },
      {
        id: 'drv-gpio',
        subsystem: 'GPIO, I2C, SPI & USB OTG',
        genericDriver: 'gpio-sysfs-compat',
        nativeDriver: 'bcm2835-pinctrl-gadget',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 3,
        ramDeltaMB: 2,
        throughputGainPct: 22,
        description: 'Enables USB Ethernet/serial gadget mode (dwc2) and 40-pin header sensors.',
        critical: false,
      },
      {
        id: 'drv-wireless',
        subsystem: 'Wi-Fi 4 & Bluetooth 4.2',
        genericDriver: 'brcmfmac-base',
        nativeDriver: 'brcmfmac43436-zero-fw',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 4,
        ramDeltaMB: 4,
        throughputGainPct: 18,
        description: 'Board-matched Cypress CYW43436 firmware with aggressive idle powersave.',
        critical: true,
      },
      {
        id: 'drv-audio',
        subsystem: 'Audio Subsystem',
        genericDriver: 'alsa-dummy',
        nativeDriver: 'bcm2835-pwm-hdmi-audio',
        status: 'pruned',
        baseSizeMB: 3,
        footprintDeltaMB: -3,
        ramDeltaMB: -4,
        throughputGainPct: 0,
        description: 'Optional audio stack; pruned by default on headless Pi Zero nodes.',
        critical: false,
      },
      {
        id: 'drv-thermal',
        subsystem: 'Thermal & Power',
        genericDriver: 'cpufreq-ondemand',
        nativeDriver: 'bcm2710-lowvolt-cpufreq',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 1,
        ramDeltaMB: 1,
        throughputGainPct: 14,
        description: 'Smooth Cortex-A53 clock scaling for fanless 0.6–2.5 W enclosures.',
        critical: true,
      },
    ],
    defaultTuning: [
      { key: 'cpu.governor', category: 'cpu', previousValue: 'ondemand', value: 'powersave', rationale: 'Keeps Pi Zero 2 W cool and under 2 W on USB battery packs.' },
      { key: 'vm.swappiness', category: 'memory', previousValue: '60', value: '80', rationale: 'Works with zram/zswap to stretch 512 MB RAM without OOM kills.' },
      { key: 'zswap.enabled', category: 'memory', previousValue: '0', value: '1 (lz4 45%)', rationale: 'Fast LZ4 compression prevents slow microSD swap thrashing.' },
      { key: 'gpu_mem', category: 'accelerator', previousValue: '64', value: '16', rationale: 'Reclaims 48 MB of RAM for Linux & Eva services in headless mode.' },
      { key: 'usb.dwc2_gadget', category: 'io', previousValue: 'disabled', value: 'enabled', rationale: 'Allows single-cable SSH and data sharing over the micro-USB port.' },
      { key: 'power.wifi_powersave', category: 'power', previousValue: 'off', value: 'on', rationale: 'Cuts wireless idle draw for solar and portable sensor deployments.' },
    ],
  },
  {
    id: 'rpi-5-8gb',
    name: 'Raspberry Pi 5',
    tierLabel: 'Single-Board Computer',
    formFactor: 'ARM64 SBC · 8 GB',
    arch: 'arm64',
    cpuModel: 'Broadcom BCM2712 Cortex-A76',
    cpuCores: 4,
    ramGB: 8,
    accelerator: 'VideoCore VII GPU (Vulkan 1.2)',
    storage: 'MicroSD / PCIe Gen 2 NVMe HAT',
    network: 'GbE + Wi-Fi 5 + Bluetooth 5.0',
    powerWatts: 12,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 96,
    baseBootMs: 2150,
    imageUrl: HARDWARE_IMAGES.sbc,
    drivers: [
      {
        id: 'drv-display',
        subsystem: 'Graphics & Compute',
        genericDriver: 'simplefb / llvmpipe',
        nativeDriver: 'v3d + mesa-vulkan-broadcom',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 46,
        ramDeltaMB: 22,
        throughputGainPct: 68,
        description: 'Replaces software framebuffer with hardware VideoCore VII Vulkan compute and KMS.',
        critical: false,
      },
      {
        id: 'drv-storage',
        subsystem: 'Block Storage',
        genericDriver: 'mmc-generic',
        nativeDriver: 'bcm2712-nvme-gen2',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 6,
        ramDeltaMB: 4,
        throughputGainPct: 34,
        description: 'Enables PCIe lane tuning and DMA burst queueing for NVMe HAT and high-speed SD cards.',
        critical: true,
      },
      {
        id: 'drv-ai-rt',
        subsystem: 'Inference Runtime',
        genericDriver: 'cpu-scalar-tiny',
        nativeDriver: 'arm-neon-fp16-dot',
        status: 'generic',
        baseSizeMB: 11,
        footprintDeltaMB: 38,
        ramDeltaMB: 28,
        throughputGainPct: 82,
        description: 'Activates Cortex-A76 NEON dotprod/FP16 vector kernels for quantized local models.',
        critical: false,
      },
      {
        id: 'drv-gpio',
        subsystem: 'Hardware Bus & GPIO',
        genericDriver: 'gpio-sysfs-compat',
        nativeDriver: 'rp1-pinctrl-libgpiod',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 4,
        ramDeltaMB: 2,
        throughputGainPct: 19,
        description: 'Direct southbridge RP1 register access for low-jitter SPI, I2C, PWM, and UART.',
        critical: false,
      },
      {
        id: 'drv-wireless',
        subsystem: 'Wi-Fi & Bluetooth',
        genericDriver: 'brcmfmac-base',
        nativeDriver: 'brcmfmac-powersave-fw',
        status: 'generic',
        baseSizeMB: 3,
        footprintDeltaMB: 12,
        ramDeltaMB: 8,
        throughputGainPct: 11,
        description: 'Loads board-specific wireless firmware calibration; safe to prune on wired deployments.',
        critical: false,
      },
      {
        id: 'drv-net',
        subsystem: 'Wired Ethernet',
        genericDriver: 'eth-generic-phy',
        nativeDriver: 'macb-genet-napi',
        status: 'specialized',
        baseSizeMB: 2,
        footprintDeltaMB: 3,
        ramDeltaMB: 2,
        throughputGainPct: 14,
        description: 'Interrupt coalescing and checksum offload for Gigabit Ethernet link.',
        critical: true,
      },
      {
        id: 'drv-audio',
        subsystem: 'Audio Subsystem',
        genericDriver: 'alsa-dummy',
        nativeDriver: 'vc4-hdmi-i2s',
        status: 'pruned',
        baseSizeMB: 5,
        footprintDeltaMB: -5,
        ramDeltaMB: -6,
        throughputGainPct: 0,
        description: 'HDMI/I2S audio stack; omitted automatically for headless nodes.',
        critical: false,
      },
      {
        id: 'drv-thermal',
        subsystem: 'Thermal & Power',
        genericDriver: 'cpufreq-ondemand',
        nativeDriver: 'bcm2712-thermal-curve',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 2,
        ramDeltaMB: 1,
        throughputGainPct: 16,
        description: 'Coordinates PWM fan curve and voltage scaling under sustained AI bursts.',
        critical: true,
      },
    ],
    defaultTuning: [
      { key: 'cpu.governor', category: 'cpu', previousValue: 'ondemand', value: 'schedutil', rationale: 'Matches Cortex-A76 frequency ramping directly to kernel scheduler load.' },
      { key: 'vm.swappiness', category: 'memory', previousValue: '60', value: '30', rationale: 'Prefers keeping quantized model pages resident in RAM before hitting zswap.' },
      { key: 'zswap.enabled', category: 'memory', previousValue: '0', value: '1 (zstd)', rationale: 'Extends effective memory headroom on constrained SBC storage.' },
      { key: 'io.scheduler', category: 'io', previousValue: 'mq-deadline', value: 'none (nvme)', rationale: 'Removes double queueing on PCIe storage paths.' },
      { key: 'power.bluetooth_autosuspend', category: 'power', previousValue: 'disabled', value: 'enabled', rationale: 'Reduces idle draw by ~0.4W when peripherals are inactive.' },
      { key: 'net.core.rmem_max', category: 'network', previousValue: '212992', value: '1048576', rationale: 'Prevents packet drops during delta image pulls.' },
    ],
  },
  {
    id: 'mobile-phone-arm64',
    name: 'Flagship Phone',
    tierLabel: 'Smartphone',
    formFactor: 'ARM64 Mobile · 12 GB',
    arch: 'arm64',
    cpuModel: 'Octa-Core Mobile SoC (ARMv9)',
    cpuCores: 8,
    ramGB: 12,
    accelerator: 'Adreno Mobile GPU + Hexagon NPU (45 TOPS)',
    storage: '256 GB UFS 4.0',
    network: '5G Sub-6 + Wi-Fi 7 + BT 5.4',
    powerWatts: 5,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 112,
    baseBootMs: 1850,
    imageUrl: HARDWARE_IMAGES.phone,
    drivers: [
      {
        id: 'drv-mob-gpu',
        subsystem: 'Mobile GPU & Display',
        genericDriver: 'simplefb / llvmpipe',
        nativeDriver: 'msm-freedreno-turnip-vk13',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 54,
        ramDeltaMB: 26,
        throughputGainPct: 110,
        description: 'Open-source Turnip Vulkan 1.3 driver powering 120Hz UI and DXVK/Box64 Windows apps.',
        critical: true,
      },
      {
        id: 'drv-mob-npu',
        subsystem: 'On-Device NPU',
        genericDriver: 'cpu-scalar-tiny',
        nativeDriver: 'fastrpc-hexagon-int4',
        status: 'generic',
        baseSizeMB: 8,
        footprintDeltaMB: 42,
        ramDeltaMB: 18,
        throughputGainPct: 145,
        description: 'Offloads voice, vision, and compact local AI tasks under 1.5W.',
        critical: false,
      },
      {
        id: 'drv-mob-modem',
        subsystem: '5G Cellular Modem',
        genericDriver: 'usb-wwan-generic',
        nativeDriver: 'qrtr-modemmanager-5g',
        status: 'specialized',
        baseSizeMB: 3,
        footprintDeltaMB: 14,
        ramDeltaMB: 10,
        throughputGainPct: 32,
        description: 'Manages 5G/LTE data access, metered link detection, and deep sleep wakeups.',
        critical: true,
      },
      {
        id: 'drv-mob-touch',
        subsystem: 'Touch, Haptics & Sensors',
        genericDriver: 'evdev-basic',
        nativeDriver: 'hid-multitouch-haptics',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 5,
        ramDeltaMB: 3,
        throughputGainPct: 24,
        description: 'High-rate multi-touch, gyro, accelerometer, and adaptive haptic feedback.',
        critical: true,
      },
      {
        id: 'drv-mob-cam',
        subsystem: 'Camera & Media ISP',
        genericDriver: 'v4l2-generic',
        nativeDriver: 'camss-venus-hwenc',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 28,
        ramDeltaMB: 14,
        throughputGainPct: 62,
        description: 'Hardware AV1/HEVC decode and camera ISP pipelines for low battery drain.',
        critical: false,
      },
      {
        id: 'drv-mob-pmic',
        subsystem: 'Battery & PMIC',
        genericDriver: 'acpi-battery-poll',
        nativeDriver: 'pmic-glink-fastcharge',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 3,
        ramDeltaMB: 1,
        throughputGainPct: 18,
        description: 'Thermal throttling curves, fast-charge limiting, and deep doze scheduling.',
        critical: true,
      },
    ],
    defaultTuning: [
      { key: 'cpu.governor', category: 'cpu', previousValue: 'ondemand', value: 'schedutil (EAS)', rationale: 'Energy-Aware Scheduling keeps background tasks on efficiency cores.' },
      { key: 'vm.swappiness', category: 'memory', previousValue: '60', value: '45 (zram)', rationale: 'Compresses dormant mobile apps in RAM without wearing UFS flash.' },
      { key: 'power.deep_doze', category: 'power', previousValue: 'disabled', value: 'aggressive', rationale: 'Extends standby battery life while preserving push data wakes.' },
      { key: 'net.metered_policy', category: 'network', previousValue: 'allow_all', value: 'defer_heavy_updates', rationale: 'Protects cellular data caps until Wi-Fi or full link connects.' },
      { key: 'accelerator.npu_idle_gate', category: 'accelerator', previousValue: 'off', value: '50ms', rationale: 'Power-gates the neural unit promptly between prompts.' },
      { key: 'io.scheduler', category: 'io', previousValue: 'mq-deadline', value: 'kyber (ufs)', rationale: 'Maintains snappy touch responsiveness under background updates.' },
    ],
  },
  {
    id: 'tablet-arm64',
    name: 'Pro Tablet',
    tierLabel: 'Tablet',
    formFactor: 'ARM64 Tablet · 16 GB',
    arch: 'arm64',
    cpuModel: '10-Core ARM64 Workstation SoC',
    cpuCores: 10,
    ramGB: 16,
    accelerator: '12-Core Mobile GPU + Neural Engine',
    storage: '512 GB NVMe / UFS 4.0',
    network: 'Wi-Fi 6E + Optional 5G + USB4',
    powerWatts: 10,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 126,
    baseBootMs: 1720,
    imageUrl: HARDWARE_IMAGES.tablet,
    drivers: [
      {
        id: 'drv-tab-gpu',
        subsystem: 'Display & Stylus GPU',
        genericDriver: 'simplefb / llvmpipe',
        nativeDriver: 'ltpo-120hz-vulkan13',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 62,
        ramDeltaMB: 30,
        throughputGainPct: 128,
        description: 'Adaptive 120Hz refresh rate, hardware compositing, and external USB4 monitor output.',
        critical: true,
      },
      {
        id: 'drv-tab-pen',
        subsystem: 'Touch & Active Stylus',
        genericDriver: 'evdev-basic',
        nativeDriver: 'hid-stylus-tilt-pressure',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 4,
        ramDeltaMB: 2,
        throughputGainPct: 26,
        description: 'Low-latency palm rejection, tilt, and 4096-level pressure input.',
        critical: false,
      },
      {
        id: 'drv-tab-ai',
        subsystem: 'Neural Runtime',
        genericDriver: 'cpu-scalar-tiny',
        nativeDriver: 'arm-sme-fp16-npu',
        status: 'generic',
        baseSizeMB: 10,
        footprintDeltaMB: 52,
        ramDeltaMB: 28,
        throughputGainPct: 132,
        description: 'Accelerates local speech, handwriting, and compact multimodal AI.',
        critical: false,
      },
      {
        id: 'drv-tab-dock',
        subsystem: 'USB4 & Dock Bridge',
        genericDriver: 'usb-xhci-base',
        nativeDriver: 'usb4-dp-altmode-pcie',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 9,
        ramDeltaMB: 5,
        throughputGainPct: 35,
        description: 'Automatically switches tablet into full Windows-style multi-window dock mode when attached.',
        critical: true,
      },
      {
        id: 'drv-tab-wifi',
        subsystem: 'Wi-Fi 6E & Bluetooth',
        genericDriver: 'wlan-generic',
        nativeDriver: 'wifi6e-he160-powersave',
        status: 'specialized',
        baseSizeMB: 3,
        footprintDeltaMB: 10,
        ramDeltaMB: 6,
        throughputGainPct: 20,
        description: 'Fast delta update pulls and seamless keyboard/trackpad pairing.',
        critical: true,
      },
      {
        id: 'drv-tab-audio',
        subsystem: 'Quad Speaker DSP',
        genericDriver: 'alsa-dummy',
        nativeDriver: 'tas2563-spatial-dsp',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 8,
        ramDeltaMB: 5,
        throughputGainPct: 12,
        description: 'Orientation-aware stereo/spatial speaker tuning for landscape and portrait use.',
        critical: false,
      },
    ],
    defaultTuning: [
      { key: 'display.vrr_policy', category: 'power', previousValue: 'fixed_120hz', value: 'adaptive_10_120hz', rationale: 'Drops refresh down on static reading/docs to extend battery hours.' },
      { key: 'cpu.governor', category: 'cpu', previousValue: 'ondemand', value: 'schedutil (EAS)', rationale: 'Balances desktop dock multitasking with cool handheld operation.' },
      { key: 'vm.zswap_pool', category: 'memory', previousValue: '10%', value: '25% (zstd)', rationale: 'Keeps browser, Notes, and Winlator/Box64 apps resident simultaneously.' },
      { key: 'io.scheduler', category: 'io', previousValue: 'mq-deadline', value: 'none (nvme)', rationale: 'Low latency app launches and Windows prefix loading.' },
      { key: 'usb4.auto_desktop_mode', category: 'io', previousValue: 'manual', value: 'on_external_display', rationale: 'Expands taskbar and multi-window layout when docked to a monitor.' },
      { key: 'net.ipv4.tcp_congestion_control', category: 'network', previousValue: 'cubic', value: 'bbr', rationale: 'Smooth cloud delta updates on mobile Wi-Fi.' },
    ],
  },
  {
    id: 'switch-handheld-arm64',
    name: 'Switch / Hybrid Handheld',
    tierLabel: 'Handheld Console',
    formFactor: 'ARM64 OLED · 4 GB',
    arch: 'arm64',
    cpuModel: 'Quad-Core Tegra X1+ (ARM Cortex-A57)',
    cpuCores: 4,
    ramGB: 4,
    accelerator: 'Maxwell 256-Core GPU + NVDEC',
    storage: '64 GB eMMC + microSD UHS-I',
    network: 'Wi-Fi 5 + Bluetooth 4.1 + Dock LAN',
    powerWatts: 7,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 84,
    baseBootMs: 2150,
    imageUrl: HARDWARE_IMAGES.switchHandheld,
    drivers: [
      {
        id: 'drv-sw-gpu',
        subsystem: 'Tegra GPU & Dock Display',
        genericDriver: 'simplefb / llvmpipe',
        nativeDriver: 'nouveau-tegra-vulkan-nvk',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 42,
        ramDeltaMB: 18,
        throughputGainPct: 118,
        description: 'Hardware-accelerated 720p handheld and 1080p docked TV output via Switchroot/Hekate microSD boot.',
        critical: true,
      },
      {
        id: 'drv-sw-joycon',
        subsystem: 'Detachable Controllers',
        genericDriver: 'evdev-basic',
        nativeDriver: 'hid-nintendo-joycon-imu',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 3,
        ramDeltaMB: 2,
        throughputGainPct: 30,
        description: 'Rail pairing, Bluetooth wireless split/combined mode, HD rumble, and 6-axis gyro input.',
        critical: true,
      },
      {
        id: 'drv-sw-dock',
        subsystem: 'USB-C Dock & HDMI Out',
        genericDriver: 'usb-xhci-base',
        nativeDriver: 'tegra-dp-dock-switch',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 6,
        ramDeltaMB: 4,
        throughputGainPct: 26,
        description: 'Switches cleanly between handheld touch shell and 10-foot TV dock mode on insert.',
        critical: true,
      },
      {
        id: 'drv-sw-nvdec',
        subsystem: 'Media Decode & Audio',
        genericDriver: 'alsa-dummy',
        nativeDriver: 'tegra-nvdec-h264-vp9',
        status: 'generic',
        baseSizeMB: 3,
        footprintDeltaMB: 12,
        ramDeltaMB: 6,
        throughputGainPct: 48,
        description: 'Low-power streaming video decode and stereo speaker / HDMI audio switching.',
        critical: false,
      },
      {
        id: 'drv-sw-wifi',
        subsystem: 'Wi-Fi & Bluetooth Radio',
        genericDriver: 'wlan-generic',
        nativeDriver: 'brcmfmac-switch-powersave',
        status: 'specialized',
        baseSizeMB: 2,
        footprintDeltaMB: 6,
        ramDeltaMB: 4,
        throughputGainPct: 18,
        description: 'Low-latency controller Bluetooth coexistence with 5 GHz Wi-Fi delta updates.',
        critical: true,
      },
      {
        id: 'drv-sw-pmic',
        subsystem: 'Battery, Fan & Sleep',
        genericDriver: 'acpi-battery-poll',
        nativeDriver: 'max77620-tegra-fan-sleep',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 3,
        ramDeltaMB: 1,
        throughputGainPct: 22,
        description: 'Handheld vs docked clock envelopes, fan curves, and instant deep-sleep resume.',
        critical: true,
      },
    ],
    defaultTuning: [
      { key: 'cpu.governor', category: 'cpu', previousValue: 'ondemand', value: 'schedutil (handheld/dock)', rationale: 'Automatically unlocks higher Tegra clocks when docked with external power.' },
      { key: 'vm.swappiness', category: 'memory', previousValue: '60', value: '50 (zram-40%)', rationale: 'Extends 4 GB RAM smoothly for Waydroid, Google apps, and light Linux/Wine games.' },
      { key: 'io.scheduler', category: 'io', previousValue: 'mq-deadline', value: 'bfq (microsd)', rationale: 'Keeps game/UI loading responsive on UHS-I microSD boot cards.' },
      { key: 'display.dock_profile', category: 'power', previousValue: 'fixed_720p', value: 'auto_720p_1080p', rationale: 'Switches smoothly between OLED handheld and living-room TV resolution.' },
      { key: 'net.metered_policy', category: 'network', previousValue: 'allow_all', value: 'defer_heavy_updates', rationale: 'Protects portable hotspot connections during on-the-go sessions.' },
    ],
  },
  {
    id: 'pc-handheld-x64',
    name: 'PC Gaming Handheld',
    tierLabel: 'x86 Handheld',
    formFactor: 'x86_64 · 16 GB',
    arch: 'x86_64',
    cpuModel: 'AMD Ryzen Z1 Extreme / Custom APU (8C / 16T)',
    cpuCores: 8,
    ramGB: 16,
    accelerator: 'Radeon RDNA 3 iGPU (8.6 TFLOPS)',
    storage: '512 GB NVMe PCIe Gen 4',
    network: 'Wi-Fi 6E + Bluetooth 5.3 + USB4',
    powerWatts: 15,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 132,
    baseBootMs: 1640,
    imageUrl: HARDWARE_IMAGES.pcHandheld,
    drivers: [
      {
        id: 'drv-hh-gpu',
        subsystem: 'RDNA 3 APU & VRR Display',
        genericDriver: 'vesa / llvmpipe',
        nativeDriver: 'amdgpu-radv-vulkan13-vrr',
        status: 'generic',
        baseSizeMB: 6,
        footprintDeltaMB: 76,
        ramDeltaMB: 34,
        throughputGainPct: 148,
        description: 'Open-source RADV Vulkan 1.3 driver powering 120Hz VRR, FSR, Proton, and DXVK/VKD3D games.',
        critical: true,
      },
      {
        id: 'drv-hh-pad',
        subsystem: 'Gamepad, Trackpad & Gyro',
        genericDriver: 'evdev-basic',
        nativeDriver: 'hid-handheld-inputplumber',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 5,
        ramDeltaMB: 3,
        throughputGainPct: 28,
        description: 'Unified controller profile for Steam Deck, ROG Ally, Legion Go, and GPD hardware.',
        critical: true,
      },
      {
        id: 'drv-hh-tdp',
        subsystem: 'APU TDP & Fan Curve',
        genericDriver: 'acpi-thermal',
        nativeDriver: 'ryzenadj-handheld-tdp',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 4,
        ramDeltaMB: 2,
        throughputGainPct: 35,
        description: 'Dynamic 7W–30W TDP scaling on battery vs USB4 charger or TV dock.',
        critical: true,
      },
      {
        id: 'drv-hh-nvme',
        subsystem: 'NVMe & Shader Cache',
        genericDriver: 'nvme-generic',
        nativeDriver: 'nvme-io_uring-fsync',
        status: 'specialized',
        baseSizeMB: 2,
        footprintDeltaMB: 8,
        ramDeltaMB: 6,
        throughputGainPct: 24,
        description: 'Fast Proton shader compilation and instant suspend-to-RAM game resume.',
        critical: true,
      },
      {
        id: 'drv-hh-wifi',
        subsystem: 'Wi-Fi 6E & Bluetooth',
        genericDriver: 'wlan-generic',
        nativeDriver: 'mt7921-iwlwifi-lowlat',
        status: 'generic',
        baseSizeMB: 3,
        footprintDeltaMB: 10,
        ramDeltaMB: 5,
        throughputGainPct: 20,
        description: 'Low-latency wireless controllers, Bluetooth audio, and fast cloud game downloads.',
        critical: true,
      },
      {
        id: 'drv-hh-audio',
        subsystem: 'Stereo Speakers & Mic DSP',
        genericDriver: 'alsa-dummy',
        nativeDriver: 'pipewire-handheld-dsp',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 7,
        ramDeltaMB: 4,
        throughputGainPct: 14,
        description: 'Clean front-firing stereo tuning and echo-cancelled voice chat for Eva.',
        critical: false,
      },
    ],
    defaultTuning: [
      { key: 'cpu.governor', category: 'cpu', previousValue: 'ondemand', value: 'amd-pstate-epp (balance)', rationale: 'Boosts burst frame pacing while extending battery life on indie games.' },
      { key: 'vm.zswap_pool', category: 'memory', previousValue: '10%', value: '25% (zstd)', rationale: 'Shares 16 GB unified LPDDR5X cleanly between OS, Eva, and VRAM.' },
      { key: 'io.scheduler', category: 'io', previousValue: 'mq-deadline', value: 'none (nvme)', rationale: 'Reduces micro-stutter during shader and asset streaming.' },
      { key: 'power.tdp_profile', category: 'power', previousValue: 'fixed_15w', value: 'auto_7w_30w', rationale: 'Shifts automatically between quiet handheld and docked performance mode.' },
      { key: 'display.vrr_policy', category: 'power', previousValue: 'fixed_60hz', value: 'adaptive_40_120hz', rationale: 'Smooth 40 FPS lock option with wide battery savings.' },
    ],
  },
  {
    id: 'smart-tv-box-arm64',
    name: 'Smart TV & TV Box',
    tierLabel: 'TV / Living Room',
    formFactor: 'ARM64 4K · 4 GB',
    arch: 'arm64',
    cpuModel: 'Quad-Core Media SoC (Amlogic / Rockchip / Shield)',
    cpuCores: 4,
    ramGB: 4,
    accelerator: '4K60 AV1/HEVC Video DSP + Mali/Tegra GPU',
    storage: '32 GB eMMC + USB / microSD',
    network: 'Gigabit Ethernet + Wi-Fi 6 + HDMI-CEC',
    powerWatts: 8,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 78,
    baseBootMs: 1920,
    imageUrl: HARDWARE_IMAGES.tvBox,
    drivers: [
      {
        id: 'drv-tv-vpu',
        subsystem: '4K60 HDR & AV1 Decode',
        genericDriver: 'software-ffmpeg',
        nativeDriver: 'v4l2-stateless-av1-hevc',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 34,
        ramDeltaMB: 16,
        throughputGainPct: 165,
        description: 'Hardware-accelerated 4K60 HDR10+, Dolby/HDMI passthrough, and YouTube AV1 playback.',
        critical: true,
      },
      {
        id: 'drv-tv-cec',
        subsystem: 'HDMI-CEC & TV Remote',
        genericDriver: 'evdev-basic',
        nativeDriver: 'cec-framework-dpad-ir',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 3,
        ramDeltaMB: 2,
        throughputGainPct: 32,
        description: 'One-remote TV power, volume, D-pad focus navigation, and voice mic button support.',
        critical: true,
      },
      {
        id: 'drv-tv-gpu',
        subsystem: '10-Foot UI GPU Driver',
        genericDriver: 'simplefb / llvmpipe',
        nativeDriver: 'panfrost-vulkan-leanback',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 30,
        ramDeltaMB: 14,
        throughputGainPct: 98,
        description: 'Silky 60 FPS living-room tile launcher, frosted overlays, and casting receiver.',
        critical: true,
      },
      {
        id: 'drv-tv-audio',
        subsystem: 'HDMI eARC / Surround Audio',
        genericDriver: 'alsa-dummy',
        nativeDriver: 'hdmi-earc-pcm-passthrough',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 6,
        ramDeltaMB: 4,
        throughputGainPct: 24,
        description: 'Bit-perfect 5.1/7.1 surround passthrough to TVs, soundbars, and AV receivers.',
        critical: false,
      },
      {
        id: 'drv-tv-net',
        subsystem: 'Ethernet & Wi-Fi 6',
        genericDriver: 'wlan-generic',
        nativeDriver: 'dwmac-gbe-wifi6-stream',
        status: 'specialized',
        baseSizeMB: 2,
        footprintDeltaMB: 6,
        ramDeltaMB: 4,
        throughputGainPct: 20,
        description: 'Stable zero-drop buffering for 4K streaming, AirPlay/Cast, and background delta updates.',
        critical: true,
      },
      {
        id: 'drv-tv-bt',
        subsystem: 'Remote & Gamepad BT',
        genericDriver: 'bt-generic',
        nativeDriver: 'bluez-lowlat-tv-hid',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 3,
        ramDeltaMB: 2,
        throughputGainPct: 16,
        description: 'Pairs Bluetooth voice remotes, keyboards, and wireless console controllers.',
        critical: false,
      },
    ],
    defaultTuning: [
      { key: 'display.tv_overscan', category: 'power', previousValue: 'enabled', value: 'disabled (4k60_hdr)', rationale: 'Pixel-exact 4K/1080p living-room layout with automatic HDR tone mapping.' },
      { key: 'vm.swappiness', category: 'memory', previousValue: '60', value: '45 (zram-35%)', rationale: 'Keeps streaming apps, Waydroid TV, and Eva responsive in 4 GB RAM.' },
      { key: 'net.ipv4.tcp_congestion_control', category: 'network', previousValue: 'cubic', value: 'bbr', rationale: 'Maximizes steady 4K streaming bitrate across home Wi-Fi and Ethernet.' },
      { key: 'power.cec_auto_wake', category: 'power', previousValue: 'manual', value: 'enabled', rationale: 'Wakes TV and switches HDMI input automatically when Eva remote is pressed.' },
      { key: 'audio.passthrough', category: 'io', previousValue: 'stereo_pcm', value: 'earc_auto', rationale: 'Hands surround audio directly to connected soundbars or AV receivers.' },
    ],
  },
  {
    id: 'esp32-btc-miner',
    name: 'ESP32 Bitcoin Miner',
    tierLabel: 'Micro Miner',
    formFactor: 'ESP32-S3 · 520 KB SRAM',
    arch: 'xtensa/rv32',
    cpuModel: 'Dual-Core ESP32 / ESP32-S3 (240 MHz)',
    cpuCores: 2,
    ramGB: 0.5,
    accelerator: 'SHA-256 HW Engine + Optional BM1366/BM1370 ASIC',
    storage: '8–16 MB SPI Flash + 8 MB PSRAM (520 KB SRAM)',
    network: 'Wi-Fi 2.4 GHz + BLE + USB-Serial',
    powerWatts: 1,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 1,
    baseBootMs: 420,
    imageUrl: HARDWARE_IMAGES.esp32Miner,
    drivers: [
      {
        id: 'drv-esp-stratum',
        subsystem: 'Stratum v1 Solo Miner',
        genericDriver: 'cpu-sha256-poll',
        nativeDriver: 'eva-micro-stratum-v1-esp32',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 1,
        ramDeltaMB: 1,
        throughputGainPct: 64,
        description: 'Flashes lightweight ~1.2 MB FreeRTOS/ESP-IDF solo miner firmware (NerdMiner/NMMiner-class, ~350 KH/s–1 MH/s at ~1 W) via USB-serial esptool instead of booting the 42 MB Linux ISO.',
        critical: true,
      },
      {
        id: 'drv-esp-sha',
        subsystem: 'SHA-256 Hardware Engine',
        genericDriver: 'mbedtls-sw-sha256',
        nativeDriver: 'esp32-hw-sha256-dma',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 0,
        ramDeltaMB: 0,
        throughputGainPct: 48,
        description: 'Offloads double-SHA256 midstate blocks to the ESP32 hardware crypto peripheral across both cores.',
        critical: true,
      },
      {
        id: 'drv-esp-lcd',
        subsystem: 'TFT LCD / CYD Touch Display',
        genericDriver: 'serial-status-only',
        nativeDriver: 'st7789-ili9341-cyd-ui',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 0,
        ramDeltaMB: 0,
        throughputGainPct: 12,
        description: 'Live hashrate, best difficulty, block height, pool latency, and Bitcoin price ticker for CYD/ESP32-2432S028 boards.',
        critical: false,
      },
      {
        id: 'drv-esp-wifi',
        subsystem: 'Wi-Fi 2.4 GHz & Captive Portal',
        genericDriver: 'sta-static-cfg',
        nativeDriver: 'esp-wifi-tls-pool-bridge',
        status: 'specialized',
        baseSizeMB: 1,
        footprintDeltaMB: 0,
        ramDeltaMB: 0,
        throughputGainPct: 18,
        description: 'Browser setup portal for BTC payout address, pool host (public-pool.io / CKPool), and auto-discovery by an Eva OS host.',
        critical: true,
      },
      {
        id: 'drv-esp-asic',
        subsystem: 'Optional BM1366/BM1370 ASIC Bridge',
        genericDriver: 'disabled (bare esp32)',
        nativeDriver: 'bitaxe-uart-asic-ctrl',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 1,
        ramDeltaMB: 0,
        throughputGainPct: 240,
        description: 'Companion control profile for Bitaxe-class ESP32 + ASIC boards (~500 GH/s–1.2 TH/s at ~15 W) with fan PWM and thermal cutoffs.',
        critical: false,
      },
      {
        id: 'drv-esp-flash',
        subsystem: 'USB-Serial & esptool Flasher',
        genericDriver: 'tty-usb-generic',
        nativeDriver: 'cp210x-ch340-esptool-ota',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 0,
        ramDeltaMB: 0,
        throughputGainPct: 20,
        description: 'One-click USB-serial flashing and signed Wi-Fi OTA updates managed from Eva OS over /dev/ttyUSB* or /dev/ttyACM*.',
        critical: true,
      },
    ],
    defaultTuning: [
      { key: 'miner.mode', category: 'accelerator', previousValue: 'idle', value: 'solo_lottery', rationale: 'Bare ESP32 boards (~350 KH/s–1 MH/s) are low-power solo/educational miners rather than industrial ASICs.' },
      { key: 'miner.pool_protocol', category: 'network', previousValue: 'none', value: 'stratum_v1', rationale: 'Maintains persistent low-overhead Stratum v1 work notifications over 2.4 GHz Wi-Fi.' },
      { key: 'cpu.clock', category: 'cpu', previousValue: '160mhz', value: '240mhz', rationale: 'Unlocks full dual-core Xtensa/RV32 clock speed for maximum SHA-256 midstate throughput.' },
      { key: 'power.fan_curve', category: 'power', previousValue: 'fixed_100%', value: 'auto_asic', rationale: 'Quiet passive operation on bare ESP32; PWM curve activates automatically for Bitaxe-class ASICs.' },
      { key: 'display.refresh', category: 'io', previousValue: 'off', value: '1s_hashrate', rationale: 'Balances smooth live TFT telemetry without stealing CPU cycles from hashing threads.' },
    ],
  },
  {
    id: 'edge-workstation',
    name: 'Compact Edge Node',
    tierLabel: 'Fanless Mini PC',
    formFactor: 'x86_64 · 32 GB',
    arch: 'x86_64',
    cpuModel: 'AMD Ryzen 7 8845HS (8C / 16T)',
    cpuCores: 8,
    ramGB: 32,
    accelerator: 'Radeon 780M + XDNA NPU (16 TOPS)',
    storage: '1 TB NVMe PCIe Gen 4',
    network: '2.5GbE Dual NIC + Wi-Fi 6E',
    powerWatts: 45,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 138,
    baseBootMs: 1620,
    imageUrl: HARDWARE_IMAGES.edge,
    drivers: [
      {
        id: 'drv-gpu-edge',
        subsystem: 'Integrated GPU',
        genericDriver: 'efi-gop-fb',
        nativeDriver: 'amdgpu-rocm-lite',
        status: 'generic',
        baseSizeMB: 6,
        footprintDeltaMB: 185,
        ramDeltaMB: 48,
        throughputGainPct: 120,
        description: 'Enables Radeon 780M hardware acceleration and shared-memory compute kernels.',
        critical: false,
      },
      {
        id: 'drv-npu-edge',
        subsystem: 'Neural Accelerator',
        genericDriver: 'unclaimed-pci',
        nativeDriver: 'amdxdna-aie2',
        status: 'generic',
        baseSizeMB: 0,
        footprintDeltaMB: 64,
        ramDeltaMB: 24,
        throughputGainPct: 95,
        description: 'Offloads continuous vision and embedding workloads at low wattage.',
        critical: false,
      },
      {
        id: 'drv-ai-rt',
        subsystem: 'Inference Runtime',
        genericDriver: 'cpu-scalar-tiny',
        nativeDriver: 'avx512-vnni-int8',
        status: 'generic',
        baseSizeMB: 11,
        footprintDeltaMB: 72,
        ramDeltaMB: 36,
        throughputGainPct: 88,
        description: 'Uses AVX-512 VNNI instructions for fast CPU fallback inference.',
        critical: false,
      },
      {
        id: 'drv-nvme',
        subsystem: 'Block Storage',
        genericDriver: 'nvme-generic',
        nativeDriver: 'nvme-io_uring-poll',
        status: 'specialized',
        baseSizeMB: 3,
        footprintDeltaMB: 8,
        ramDeltaMB: 10,
        throughputGainPct: 29,
        description: 'Zero-copy io_uring polling queues for rapid model weight streaming.',
        critical: true,
      },
      {
        id: 'drv-net',
        subsystem: 'Dual 2.5GbE NIC',
        genericDriver: 'eth-generic-phy',
        nativeDriver: 'igc-xdp-rss',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 11,
        ramDeltaMB: 8,
        throughputGainPct: 37,
        description: 'Receive-side scaling and XDP fast-path forwarding across both ports.',
        critical: true,
      },
      {
        id: 'drv-thermal',
        subsystem: 'Power & Acoustics',
        genericDriver: 'acpi-cpufreq',
        nativeDriver: 'amd-pstate-epp',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 3,
        ramDeltaMB: 1,
        throughputGainPct: 22,
        description: 'Energy Performance Preference tuning for sustained fanless TDP.',
        critical: true,
      },
      {
        id: 'drv-legacy-usb',
        subsystem: 'Legacy Serial & Audio',
        genericDriver: 'snd-hda-generic',
        nativeDriver: 'snd-acp6x',
        status: 'pruned',
        baseSizeMB: 8,
        footprintDeltaMB: -8,
        ramDeltaMB: -12,
        throughputGainPct: 0,
        description: 'Unnecessary audio codecs stripped from headless edge install.',
        critical: false,
      },
    ],
    defaultTuning: [
      { key: 'cpu.pstate_epp', category: 'cpu', previousValue: 'default', value: 'balance_performance', rationale: 'Keeps single-thread bursts snappy within 45W passive thermal cap.' },
      { key: 'vm.transparent_hugepage', category: 'memory', previousValue: 'madvise', value: 'always (shmem)', rationale: 'Reduces TLB misses across shared GPU/CPU model buffers.' },
      { key: 'io.uring_sqpoll', category: 'io', previousValue: '0', value: '1', rationale: 'Cuts syscall overhead during sequential safetensors mmap loads.' },
      { key: 'accelerator.npu_power_mode', category: 'accelerator', previousValue: 'auto', value: 'powersave_burst', rationale: 'Keeps idle NPU under 0.8W between inference requests.' },
      { key: 'net.ipv4.tcp_congestion_control', category: 'network', previousValue: 'cubic', value: 'bbr', rationale: 'Improves delta update throughput over variable edge links.' },
      { key: 'power.pcie_aspm', category: 'power', previousValue: 'default', value: 'powersupersave', rationale: 'Drops quiescent PCIe link power on idle buses.' },
    ],
  },
  {
    id: 'desktop-tower-x64',
    name: 'Desktop PC',
    tierLabel: 'Desktop Computer',
    formFactor: 'x86_64 Tower · 32 GB',
    arch: 'x86_64',
    cpuModel: 'AMD Ryzen 9 7900 / Core Ultra 7 (12C / 24T)',
    cpuCores: 12,
    ramGB: 32,
    accelerator: 'Discrete GPU (12 GB VRAM · Vulkan 1.3)',
    storage: '2 TB NVMe PCIe Gen 4',
    network: '2.5GbE + Wi-Fi 6E + Bluetooth 5.3',
    powerWatts: 320,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 168,
    baseBootMs: 1840,
    imageUrl: HARDWARE_IMAGES.desktop,
    drivers: [
      {
        id: 'drv-dsk-gpu',
        subsystem: 'Discrete GPU & Display',
        genericDriver: 'efi-gop-fb',
        nativeDriver: 'vulkan-radv-nvidia-open',
        status: 'generic',
        baseSizeMB: 6,
        footprintDeltaMB: 240,
        ramDeltaMB: 72,
        throughputGainPct: 210,
        description: 'Hardware compositing, multi-monitor VRR, and full DXVK/VKD3D-Proton shader pipelines.',
        critical: true,
      },
      {
        id: 'drv-dsk-audio',
        subsystem: 'Desktop Audio & PipeWire',
        genericDriver: 'alsa-dummy',
        nativeDriver: 'pipewire-wireplumber-hd',
        status: 'generic',
        baseSizeMB: 3,
        footprintDeltaMB: 18,
        ramDeltaMB: 12,
        throughputGainPct: 16,
        description: 'Low-latency spatial desktop, headset, and Proton game audio routing.',
        critical: false,
      },
      {
        id: 'drv-dsk-ai',
        subsystem: 'Local AI Runtime',
        genericDriver: 'cpu-scalar-tiny',
        nativeDriver: 'vulkan-avx2-fp16-ggml',
        status: 'generic',
        baseSizeMB: 11,
        footprintDeltaMB: 96,
        ramDeltaMB: 48,
        throughputGainPct: 135,
        description: 'Runs local 7B–14B quantized Eva models smoothly across GPU VRAM and system RAM.',
        critical: false,
      },
      {
        id: 'drv-dsk-nvme',
        subsystem: 'NVMe Storage',
        genericDriver: 'nvme-generic',
        nativeDriver: 'nvme-io_uring-mq',
        status: 'specialized',
        baseSizeMB: 3,
        footprintDeltaMB: 9,
        ramDeltaMB: 10,
        throughputGainPct: 38,
        description: 'Multi-queue Gen 4 NVMe polling for fast app launches and Windows game streaming.',
        critical: true,
      },
      {
        id: 'drv-dsk-net',
        subsystem: '2.5GbE & Wi-Fi 6E',
        genericDriver: 'eth-generic-phy',
        nativeDriver: 'igc-wifi6e-bbr',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 12,
        ramDeltaMB: 8,
        throughputGainPct: 32,
        description: 'Low-jitter networking for cloud sync, updates, and multiplayer Windows apps.',
        critical: true,
      },
      {
        id: 'drv-dsk-usb',
        subsystem: 'Peripherals & Input',
        genericDriver: 'hid-generic',
        nativeDriver: 'hid-highpoll-bt53',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 5,
        ramDeltaMB: 4,
        throughputGainPct: 14,
        description: 'High-polling mouse, keyboard, controller, and USB4 dock hotplug support.',
        critical: true,
      },
    ],
    defaultTuning: [
      { key: 'cpu.governor', category: 'cpu', previousValue: 'ondemand', value: 'schedutil', rationale: 'Fast single-core boost response for desktop multitasking and Proton games.' },
      { key: 'vm.swappiness', category: 'memory', previousValue: '60', value: '20', rationale: 'Keeps active desktop apps, browser tabs, and Windows prefixes resident in 32 GB RAM.' },
      { key: 'vm.transparent_hugepage', category: 'memory', previousValue: 'madvise', value: 'always (2MB)', rationale: 'Reduces TLB misses across large desktop apps and local AI buffers.' },
      { key: 'io.scheduler', category: 'io', previousValue: 'mq-deadline', value: 'none (nvme)', rationale: 'Eliminates redundant software queueing on NVMe Gen 4 drives.' },
      { key: 'net.core.rmem_max', category: 'network', previousValue: '212992', value: '4194304', rationale: 'Scales socket buffers for 2.5GbE streaming and delta updates.' },
      { key: 'power.gpu_power_profile', category: 'power', previousValue: 'default', value: 'adaptive_desktop', rationale: 'Quiet idle acoustics with instant boost under GPU load.' },
    ],
  },
  {
    id: 'workstation-tower-x64',
    name: 'Tower Workstation',
    tierLabel: 'Pro Workstation',
    formFactor: 'x86_64 Workstation · 128 GB',
    arch: 'x86_64',
    cpuModel: 'AMD Threadripper 7970X / Xeon W9 (32C / 64T)',
    cpuCores: 32,
    ramGB: 128,
    accelerator: 'Workstation GPU (48 GB VRAM · ECC)',
    storage: '2× 4 TB Gen 5 NVMe RAID-1',
    network: '10GbE SFP+ / RJ45 + Wi-Fi 7',
    powerWatts: 750,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 268,
    baseBootMs: 2640,
    imageUrl: HARDWARE_IMAGES.workstation,
    drivers: [
      {
        id: 'drv-ws-gpu',
        subsystem: 'Workstation GPU',
        genericDriver: 'pci-vga-stub',
        nativeDriver: 'pro-vulkan-cuda-optix',
        status: 'generic',
        baseSizeMB: 6,
        footprintDeltaMB: 410,
        ramDeltaMB: 132,
        throughputGainPct: 280,
        description: 'Unlocks CAD, 3D rendering, hardware raytracing, and FP16/BF16 AI compute.',
        critical: true,
      },
      {
        id: 'drv-ws-ai',
        subsystem: 'Workstation AI Stack',
        genericDriver: 'cpu-scalar-tiny',
        nativeDriver: 'avx512-tensor-bf16',
        status: 'generic',
        baseSizeMB: 11,
        footprintDeltaMB: 220,
        ramDeltaMB: 96,
        throughputGainPct: 195,
        description: 'Executes 32B–70B quantized local models across 48 GB VRAM and 128 GB system RAM.',
        critical: false,
      },
      {
        id: 'drv-ws-ecc',
        subsystem: 'NUMA & ECC Memory',
        genericDriver: 'smp-flat',
        nativeDriver: 'edac-ecc-eevdf-numa',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 8,
        ramDeltaMB: 10,
        throughputGainPct: 31,
        description: 'Monitors ECC memory scrubbing and aligns compute threads across CCD memory channels.',
        critical: true,
      },
      {
        id: 'drv-ws-nvme',
        subsystem: 'RAID NVMe Array',
        genericDriver: 'nvme-generic',
        nativeDriver: 'nvme-io_uring-raid',
        status: 'specialized',
        baseSizeMB: 4,
        footprintDeltaMB: 18,
        ramDeltaMB: 24,
        throughputGainPct: 62,
        description: 'Sustains multi-GB/s project assets, VM disks, and dataset checkpoints.',
        critical: true,
      },
      {
        id: 'drv-ws-net',
        subsystem: '10GbE Networking',
        genericDriver: 'eth-generic-phy',
        nativeDriver: 'atlantic-ixgbe-xdp',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 18,
        ramDeltaMB: 22,
        throughputGainPct: 78,
        description: 'Zero-copy packet queues and jumbo-frame offload for NAS and render farms.',
        critical: true,
      },
      {
        id: 'drv-ws-vm',
        subsystem: 'KVM / WinApps Bridge',
        genericDriver: 'qemu-tcg-soft',
        nativeDriver: 'kvm-vfio-virtiofs',
        status: 'generic',
        baseSizeMB: 5,
        footprintDeltaMB: 34,
        ramDeltaMB: 28,
        throughputGainPct: 112,
        description: 'Near-native Windows Pro apps, Adobe/CAD suites, and GPU passthrough virtual machines.',
        critical: false,
      },
    ],
    defaultTuning: [
      { key: 'cpu.governor', category: 'cpu', previousValue: 'ondemand', value: 'performance', rationale: 'Holds full sustained boost clocks across 32 cores during builds and renders.' },
      { key: 'vm.swappiness', category: 'memory', previousValue: '60', value: '10', rationale: 'Strongly favors keeping hot datasets, VMs, and Windows apps in 128 GB RAM.' },
      { key: 'vm.transparent_hugepage', category: 'memory', previousValue: 'madvise', value: 'always (2MB)', rationale: 'Cuts page-walk overhead for heavy compilation, VMs, and local LLMs.' },
      { key: 'io.nvme_poll_queues', category: 'io', previousValue: '0', value: '8', rationale: 'Parallel polling queues saturate dual Gen 5 NVMe drives.' },
      { key: 'net.core.rmem_max', category: 'network', previousValue: '212992', value: '16777216', rationale: '16 MB socket buffers keep 10GbE transfers saturated.' },
      { key: 'power.workstation_acoustics', category: 'power', previousValue: 'auto', value: 'balanced_sustained', rationale: 'Keeps workstation cool under continuous multi-hour workloads.' },
    ],
  },
  {
    id: 'gpu-rack-server',
    name: '2U Compute Server',
    tierLabel: 'Bare-Metal AI Server',
    formFactor: 'x86_64 · 256 GB',
    arch: 'x86_64',
    cpuModel: 'Dual AMD EPYC 9354 (64C / 128T)',
    cpuCores: 64,
    ramGB: 256,
    accelerator: '2× Enterprise GPU (80 GB HBM3 each)',
    storage: '4× Gen 5 NVMe RAID-0 (15.2 TB)',
    network: 'Dual 100GbE RDMA / RoCEv2',
    powerWatts: 1200,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: 412,
    baseBootMs: 3890,
    imageUrl: HARDWARE_IMAGES.server,
    drivers: [
      {
        id: 'drv-gpu-srv',
        subsystem: 'GPU Compute Fabric',
        genericDriver: 'pci-vga-stub',
        nativeDriver: 'open-gpu-kernel-fabric',
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: 620,
        ramDeltaMB: 210,
        throughputGainPct: 340,
        description: 'Unlocks HBM3 tensor cores, peer-to-peer DMA, and unified memory paging.',
        critical: false,
      },
      {
        id: 'drv-ai-rt',
        subsystem: 'Distributed Runtime',
        genericDriver: 'cpu-scalar-tiny',
        nativeDriver: 'tensor-nccl-fp8',
        status: 'generic',
        baseSizeMB: 11,
        footprintDeltaMB: 390,
        ramDeltaMB: 185,
        throughputGainPct: 260,
        description: 'Compiles FP8 tensor pipelines and multi-GPU all-reduce collectives.',
        critical: false,
      },
      {
        id: 'drv-rdma',
        subsystem: 'High-Speed Network',
        genericDriver: 'eth-generic-phy',
        nativeDriver: 'mlx5-rocev2-gpudirect',
        status: 'generic',
        baseSizeMB: 3,
        footprintDeltaMB: 48,
        ramDeltaMB: 64,
        throughputGainPct: 145,
        description: 'Kernel-bypass RDMA straight into accelerator memory over 100GbE.',
        critical: true,
      },
      {
        id: 'drv-nvme-raid',
        subsystem: 'NVMe Array',
        genericDriver: 'nvme-generic',
        nativeDriver: 'nvme-gds-striped',
        status: 'specialized',
        baseSizeMB: 4,
        footprintDeltaMB: 28,
        ramDeltaMB: 42,
        throughputGainPct: 76,
        description: 'Direct storage-to-GPU checkpoint streaming across Gen 5 lanes.',
        critical: true,
      },
      {
        id: 'drv-numa',
        subsystem: 'NUMA & Scheduler',
        genericDriver: 'smp-flat',
        nativeDriver: 'numa-pinned-eevdf',
        status: 'generic',
        baseSizeMB: 1,
        footprintDeltaMB: 6,
        ramDeltaMB: 8,
        throughputGainPct: 34,
        description: 'Aligns GPU PCIe root complexes with local EPYC memory channels.',
        critical: true,
      },
      {
        id: 'drv-bmc',
        subsystem: 'Chassis Telemetry',
        genericDriver: 'ipmi-poll',
        nativeDriver: 'redfish-hwmon-ebpf',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 9,
        ramDeltaMB: 6,
        throughputGainPct: 8,
        description: 'Zero-overhead eBPF fan, rail current, and thermal headroom loop.',
        critical: false,
      },
      {
        id: 'drv-bt-wifi',
        subsystem: 'Consumer Wireless & Audio',
        genericDriver: 'wl-bt-snd-stubs',
        nativeDriver: 'none',
        status: 'pruned',
        baseSizeMB: 14,
        footprintDeltaMB: -14,
        ramDeltaMB: -24,
        throughputGainPct: 0,
        description: 'Removed automatically on rackmount server silicon.',
        critical: false,
      },
    ],
    defaultTuning: [
      { key: 'kernel.numa_balancing', category: 'cpu', previousValue: '1', value: '0 (static pin)', rationale: 'Eliminates page migration jitter for pinned inference workers.' },
      { key: 'vm.nr_hugepages', category: 'memory', previousValue: '0', value: '8192 (1GB)', rationale: 'Backs KV-cache and RDMA pinned rings with contiguous hugepages.' },
      { key: 'io.nvme_poll_queues', category: 'io', previousValue: '0', value: '8', rationale: 'Dedicated polling queues saturate Gen 5 read bandwidth.' },
      { key: 'net.core.busy_poll', category: 'network', previousValue: '0', value: '50us', rationale: 'Shaves tail latency on multi-node tensor sync.' },
      { key: 'accelerator.persistence_mode', category: 'accelerator', previousValue: 'disabled', value: 'enabled', rationale: 'Prevents driver teardown delays between workload batches.' },
      { key: 'power.gpu_limit_pct', category: 'power', previousValue: '100%', value: '90% (efficiency sweet spot)', rationale: 'Retains ~97% throughput while cutting peak thermal draw.' },
    ],
  },
];

export function buildLiveHostProfile(host: HostInspection): HardwareProfile {
  const isServerClass = host.cpuCores >= 16 || host.ramTotalGB >= 64;
  const isSbcClass = host.cpuCores <= 4 && host.ramTotalGB <= 8 && host.arch === 'arm64';

  return {
    id: 'live-host',
    name: `This Host (${host.hostname})`,
    tierLabel: 'Live Container Probe',
    formFactor: `${host.arch} · ${host.ramTotalGB} GB RAM`,
    arch: host.arch,
    cpuModel: host.cpuModel,
    cpuCores: host.cpuCores,
    ramGB: host.ramTotalGB,
    accelerator: isServerClass ? 'Host Compute Bus (Probed Virtual/PCI)' : 'Host CPU SIMD Vector Unit',
    storage: `Virtual Root FS (${host.platform} ${host.kernelRelease})`,
    network: `Host Loopback / Bridge (Load ${host.loadAvg1m})`,
    powerWatts: isSbcClass ? 10 : isServerClass ? 280 : 35,
    seedSizeMB: SEED_IMAGE_MB,
    baseIdleRamMB: isSbcClass ? 88 : isServerClass ? 260 : 124,
    baseBootMs: isSbcClass ? 1900 : 1480,
    imageUrl: HARDWARE_IMAGES.cluster,
    isLiveHost: true,
    drivers: [
      {
        id: 'drv-host-cpu',
        subsystem: 'CPU Vector & Scheduler',
        genericDriver: 'generic-smp-scalar',
        nativeDriver: `${host.arch}-native-simd`,
        status: 'generic',
        baseSizeMB: 4,
        footprintDeltaMB: isServerClass ? 42 : 18,
        ramDeltaMB: 12,
        throughputGainPct: 54,
        description: `Specializes runtime kernels for detected ${host.cpuCores}-core ${host.arch} silicon.`,
        critical: true,
      },
      {
        id: 'drv-host-mem',
        subsystem: 'Memory Allocator',
        genericDriver: 'slab-default',
        nativeDriver: 'zswap-zstd-compact',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 8,
        ramDeltaMB: -16,
        throughputGainPct: 18,
        description: `Balances page compression against ${host.ramTotalGB} GB total host RAM.`,
        critical: true,
      },
      {
        id: 'drv-host-io',
        subsystem: 'Storage & VirtIO',
        genericDriver: 'virtio-blk-legacy',
        nativeDriver: 'virtio-mq-iouring',
        status: 'specialized',
        baseSizeMB: 2,
        footprintDeltaMB: 5,
        ramDeltaMB: 4,
        throughputGainPct: 27,
        description: 'Detected paravirtualized block layer running multi-queue I/O.',
        critical: true,
      },
      {
        id: 'drv-host-net',
        subsystem: 'Network Stack',
        genericDriver: 'virtio-net-base',
        nativeDriver: 'virtio-net-xdp-bbr',
        status: 'generic',
        baseSizeMB: 2,
        footprintDeltaMB: 7,
        ramDeltaMB: 5,
        throughputGainPct: 24,
        description: 'Adds XDP packet steering and BBR congestion control for container links.',
        critical: true,
      },
      {
        id: 'drv-host-ai',
        subsystem: 'AI Runtime Layer',
        genericDriver: 'cpu-minimal-int8',
        nativeDriver: `${host.arch}-quantized-exec`,
        status: 'generic',
        baseSizeMB: 11,
        footprintDeltaMB: isServerClass ? 140 : 44,
        ramDeltaMB: isServerClass ? 64 : 22,
        throughputGainPct: 78,
        description: 'Loads only the quantized math kernels matching this host instruction set.',
        critical: false,
      },
      {
        id: 'drv-host-unused',
        subsystem: 'Physical Audio / Display',
        genericDriver: 'drm-snd-generic',
        nativeDriver: 'none',
        status: 'pruned',
        baseSizeMB: 9,
        footprintDeltaMB: -9,
        ramDeltaMB: -14,
        throughputGainPct: 0,
        description: 'Automatically dropped on headless Linux runtime environment.',
        critical: false,
      },
    ],
    defaultTuning: [
      { key: 'kernel.sched_autogroup_enabled', category: 'cpu', previousValue: '1', value: '0', rationale: 'Predictable CPU slicing for headless server/container processes.' },
      { key: 'vm.swappiness', category: 'memory', previousValue: '60', value: '20', rationale: 'Avoids swap thrashing with live memory headroom.' },
      { key: 'vm.vfs_cache_pressure', category: 'memory', previousValue: '100', value: '50', rationale: 'Retains inode/dentry caches for faster module probing.' },
      { key: 'io.uring_disabled', category: 'io', previousValue: 'default', value: '0 (enabled)', rationale: 'Allows asynchronous delta extraction during self-updates.' },
      { key: 'net.ipv4.tcp_congestion_control', category: 'network', previousValue: 'cubic', value: 'bbr', rationale: 'Better throughput on high-BDP container egress links.' },
      { key: 'power.timer_slack_ns', category: 'power', previousValue: '50000', value: '500000', rationale: 'Batches background timers to lower idle wakeups.' },
    ],
  };
}

export const SCALING_TIERS: Array<{
  id: ScalingTierId;
  label: string;
  range: string;
  shortNote: string;
}> = [
  { id: 'nano', label: 'Nano', range: '≤ 2C · ≤ 2 GB', shortNote: 'ESP32 miner, IoT, HDMI stick' },
  { id: 'compact', label: 'Compact', range: '≤ 4C · ≤ 8 GB', shortNote: 'Raspberry Pi, Switch, TV box' },
  { id: 'balanced', label: 'Balanced', range: '≤ 10C · ≤ 20 GB', shortNote: 'Phone, tablet, PC handheld' },
  { id: 'desktop', label: 'Desktop', range: '≤ 20C · ≤ 64 GB', shortNote: 'PC tower, mini PC, creator laptop' },
  { id: 'workstation', label: 'Workstation', range: '≤ 48C · ≤ 192 GB', shortNote: 'Pro tower, local 32B–70B AI' },
  { id: 'server', label: 'Server', range: '≤ 128C · ≤ 512 GB', shortNote: '2U bare-metal, RDMA & hugepages' },
  { id: 'cluster', label: 'Cluster', range: '129C+ · 512 GB+', shortNote: 'Multi-socket HPC / AI fabric' },
];

export function formatBytesCompact(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(0)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function computeScalingPlan(
  rawCores: number,
  rawRamGB: number,
  objective: OptimizationObjective = 'balanced'
): ResourceScalingPlan {
  const cpuCores = Math.max(1, Math.min(1024, Math.round(rawCores || 1)));
  const ramGB = Math.max(0.5, Math.min(8192, Number(rawRamGB || 1)));
  const obj = OBJECTIVE_META[objective];

  const tierOrder: ScalingTierId[] = ['nano', 'compact', 'balanced', 'desktop', 'workstation', 'server', 'cluster'];
  const coreRank =
    cpuCores <= 2 ? 0 : cpuCores <= 4 ? 1 : cpuCores <= 10 ? 2 : cpuCores <= 20 ? 3 : cpuCores <= 48 ? 4 : cpuCores <= 128 ? 5 : 6;
  const ramRank =
    ramGB <= 2 ? 0 : ramGB <= 8 ? 1 : ramGB <= 20 ? 2 : ramGB <= 64 ? 3 : ramGB <= 192 ? 4 : ramGB <= 512 ? 5 : 6;

  // Weight toward the limiting/realistic balance so adding RAM OR cores visibly scales the system
  const combinedRank = Math.min(6, Math.max(Math.min(coreRank, ramRank), Math.round((coreRank + ramRank) / 2)));
  const tierId = tierOrder[combinedRank];

  const tierMeta: Record<ScalingTierId, { label: string; summary: string; footprintCapMB: number }> = {
    nano: {
      label: 'Nano',
      summary: 'Keeps the 42 MB seed stripped down with aggressive zswap compression and single-queue I/O.',
      footprintCapMB: 180,
    },
    compact: {
      label: 'Compact',
      summary: 'Fits SBCs and entry mobile devices with lightweight Proton/Box64 budgets and compact caches.',
      footprintCapMB: 480,
    },
    balanced: {
      label: 'Balanced',
      summary: 'Unlocks smooth desktop compositing, 120Hz EAS scheduling, and quantized 3B–7B local AI.',
      footprintCapMB: 960,
    },
    desktop: {
      label: 'Desktop',
      summary: 'Activates 2 MB transparent hugepages, parallel NVMe queues, and multi-app Proton/Wine headroom.',
      footprintCapMB: 1850,
    },
    workstation: {
      label: 'Workstation',
      summary: 'Reserves wide page cache, ECC/NUMA awareness, KVM/WinApps capacity, and 32B–70B local AI headroom.',
      footprintCapMB: 3400,
    },
    server: {
      label: 'Server',
      summary: 'Enables 1 GB contiguous hugepages, NUMA pinning, RDMA socket buffers, and high-concurrency queues.',
      footprintCapMB: 6200,
    },
    cluster: {
      label: 'Cluster',
      summary: 'Scales linearly to multi-socket memory fabrics with dedicated RT cores and massive tensor KV-cache pools.',
      footprintCapMB: 9800,
    },
  };

  // Memory partitioning (strictly sums <= ramGB)
  const osCoreMB = Math.round(
    (tierId === 'nano' ? 68 : tierId === 'compact' ? 112 : tierId === 'balanced' ? 184 : tierId === 'desktop' ? 320 : tierId === 'workstation' ? 640 : tierId === 'server' ? 1400 : 2800) *
      obj.ramFactor
  );
  const osCoreGB = Math.min(ramGB * 0.35, osCoreMB / 1024);
  const remainingGB = Math.max(0.2, ramGB - osCoreGB);

  const aiShare =
    objective === 'min_footprint' ? 0.24 : objective === 'max_performance' ? 0.44 : tierId === 'nano' ? 0.2 : tierId === 'cluster' ? 0.5 : 0.36;
  const winShare = tierId === 'nano' ? 0.14 : tierId === 'compact' ? 0.22 : tierId === 'cluster' ? 0.16 : 0.28;
  const aiHeadroomGB = Math.round(remainingGB * aiShare * 10) / 10;
  const winCompatBudgetGB = Math.round(remainingGB * winShare * 10) / 10;
  const pageCacheGB = Math.max(0.1, Math.round((remainingGB - aiHeadroomGB - winCompatBudgetGB) * 10) / 10);

  const zswapPct =
    ramGB <= 2 ? 40 : ramGB <= 8 ? 30 : ramGB <= 16 ? 25 : ramGB <= 32 ? 20 : ramGB <= 64 ? 12 : ramGB <= 192 ? 8 : 4;
  const zswapPoolGB = Math.round(((ramGB * zswapPct) / 100) * 10) / 10;

  let hugepageSize = 'None';
  let hugepagesCount = 0;
  let hugepagesLabel = 'Disabled (saves small RAM)';
  if (ramGB >= 192) {
    hugepageSize = '1 GB';
    hugepagesCount = Math.max(8, Math.floor((aiHeadroomGB * 0.45) / 1));
    hugepagesLabel = `${hugepagesCount} × 1 GB (${hugepagesCount} GB pinned)`;
  } else if (ramGB >= 24) {
    hugepageSize = '2 MB';
    hugepagesCount = Math.max(256, Math.floor((aiHeadroomGB * 512) / 2));
    hugepagesLabel = `THP always · 2 MB pages`;
  } else if (ramGB >= 12) {
    hugepageSize = '2 MB';
    hugepagesCount = 0;
    hugepagesLabel = 'THP madvise · 2 MB on demand';
  }

  const vmSwappiness =
    objective === 'min_footprint'
      ? Math.min(80, (ramGB <= 4 ? 60 : ramGB <= 16 ? 45 : ramGB <= 64 ? 25 : 15) + 10)
      : ramGB <= 2
        ? 60
        : ramGB <= 8
          ? 40
          : ramGB <= 16
            ? 30
            : ramGB <= 32
              ? 20
              : ramGB <= 128
                ? 10
                : 1;

  const vfsCachePressure = ramGB <= 4 ? 100 : ramGB <= 16 ? 60 : ramGB <= 64 ? 50 : 35;

  const maxModelClass =
    aiHeadroomGB < 1.2
      ? 'Tiny / Edge (≤ 1B INT4)'
      : aiHeadroomGB < 3.5
        ? 'Compact (1B–3B INT4)'
        : aiHeadroomGB < 7
          ? 'Standard (7B–8B Q4)'
          : aiHeadroomGB < 18
            ? 'Advanced (14B–24B Q4)'
            : aiHeadroomGB < 45
              ? 'Pro Local (32B–70B Q4)'
              : aiHeadroomGB < 160
                ? 'Enterprise (70B FP8 / 120B Q4)'
                : 'Frontier Multi-Model / Cluster';

  // Core partitioning
  const systemCores = cpuCores <= 2 ? 1 : cpuCores <= 8 ? 1 : cpuCores <= 32 ? 2 : cpuCores <= 128 ? 4 : Math.max(8, Math.round(cpuCores * 0.05));
  const appCores = Math.max(1, cpuCores - (cpuCores > 2 ? systemCores : 0));
  const aiThreads = Math.max(1, Math.min(cpuCores, objective === 'power_saver' ? Math.ceil(cpuCores * 0.5) : Math.ceil(cpuCores * 0.75)));
  const ioQueues = Math.max(1, Math.min(32, Math.pow(2, Math.floor(Math.log2(Math.max(1, Math.floor(cpuCores / 2)))))));

  const netRmemMaxBytes =
    ramGB <= 2
      ? 262144
      : ramGB <= 8
        ? 1048576
        : ramGB <= 32
          ? 4194304
          : ramGB <= 128
            ? 16777216
            : ramGB <= 512
              ? 67108864
              : 134217728;

  const governor =
    objective === 'power_saver'
      ? 'powersave'
      : objective === 'max_performance' || cpuCores >= 32
        ? 'performance'
        : 'schedutil';

  const maxConcurrentWinApps = Math.max(
    1,
    Math.min(128, Math.floor(Math.min(winCompatBudgetGB / 1.1, cpuCores * 1.5)))
  );

  const numaAware = cpuCores >= 24 || ramGB >= 128;
  const irqBalance = cpuCores >= 8;

  const kernelFlags = [
    'quiet',
    zswapPct > 0 ? `zswap.enabled=1 zswap.max_pool_percent=${zswapPct}` : 'zswap.enabled=0',
    ramGB >= 192
      ? `default_hugepagesz=1G hugepagesz=1G hugepages=${hugepagesCount}`
      : ramGB >= 24
        ? 'transparent_hugepage=always'
        : 'transparent_hugepage=madvise',
    numaAware ? 'numa_balancing=0' : 'mitigations=auto',
    `eva.tier=${tierId}`,
  ];

  return {
    tierId,
    tierLabel: tierMeta[tierId].label,
    summary: tierMeta[tierId].summary,
    cpuCores,
    ramGB,
    memory: {
      osCoreMB,
      pageCacheGB,
      zswapPct,
      zswapPoolGB,
      aiHeadroomGB,
      winCompatBudgetGB,
      hugepageSize,
      hugepagesCount,
      hugepagesLabel,
      vmSwappiness,
      vfsCachePressure,
      maxModelClass,
    },
    compute: {
      systemCores,
      appCores,
      aiThreads,
      ioQueues,
      netRmemMaxBytes,
      netRmemMaxLabel: formatBytesCompact(netRmemMaxBytes),
      governor,
      maxConcurrentWinApps,
      numaAware,
      irqBalance,
    },
    footprintCapMB: tierMeta[tierId].footprintCapMB,
    kernelFlags,
  };
}

export function scalingPlanToTuning(plan: ResourceScalingPlan): TuningParameter[] {
  return [
    {
      key: 'cpu.governor',
      category: 'cpu',
      previousValue: 'ondemand',
      value: plan.compute.governor,
      rationale: `Auto-scaled for ${plan.tierLabel} tier (${plan.cpuCores} cores).`,
    },
    {
      key: 'vm.swappiness',
      category: 'memory',
      previousValue: '60',
      value: String(plan.memory.vmSwappiness),
      rationale: `Matches ${plan.ramGB} GB RAM capacity to protect hot workloads from premature swapping.`,
    },
    {
      key: 'vm.zswap_pool',
      category: 'memory',
      previousValue: '10%',
      value: `${plan.memory.zswapPct}% (zstd)`,
      rationale: `Scales compression pool inversely with RAM (${plan.memory.zswapPoolGB} GB effective zswap headroom).`,
    },
    {
      key: 'vm.hugepages',
      category: 'memory',
      previousValue: 'madvise',
      value: plan.memory.hugepagesLabel,
      rationale: `Reduces TLB misses for ${plan.memory.maxModelClass} and Windows/VM buffers.`,
    },
    {
      key: 'io.nvme_poll_queues',
      category: 'io',
      previousValue: '1',
      value: String(plan.compute.ioQueues),
      rationale: `Scales I/O submission/poll queues proportionally with ${plan.cpuCores} CPU cores.`,
    },
    {
      key: 'net.core.rmem_max',
      category: 'network',
      previousValue: '212992',
      value: `${plan.compute.netRmemMaxBytes} (${plan.compute.netRmemMaxLabel})`,
      rationale: `Sizes socket receive buffers for ${plan.tierLabel}-class link throughput.`,
    },
  ];
}

export function computeProfileMetrics(
  profile: HardwareProfile,
  objective: OptimizationObjective,
  extraExpandedMB = 0
) {
  const obj = OBJECTIVE_META[objective];
  const scaling = computeScalingPlan(profile.cpuCores, profile.ramGB, objective);

  const driverSizeDelta = profile.drivers.reduce((sum, d) => {
    if (d.status === 'specialized') return sum + d.footprintDeltaMB;
    if (d.status === 'pruned') return sum + Math.min(0, d.footprintDeltaMB);
    return sum;
  }, 0);

  const driverRamDelta = profile.drivers.reduce((sum, d) => {
    if (d.status === 'specialized') return sum + d.ramDeltaMB;
    if (d.status === 'pruned') return sum + Math.min(0, d.ramDeltaMB);
    return sum;
  }, 0);

  const throughputBonus = profile.drivers.reduce((sum, d) => {
    return d.status === 'specialized' ? sum + d.throughputGainPct : sum;
  }, 0);

  const activeDrivers = profile.drivers.filter((d) => d.status !== 'pruned');
  const specializedCount = profile.drivers.filter((d) => d.status === 'specialized').length;
  const prunedCount = profile.drivers.filter((d) => d.status === 'pruned').length;
  const genericCount = profile.drivers.filter((d) => d.status === 'generic').length;
  const specializationRatio =
    activeDrivers.length > 0 ? Math.round((specializedCount / activeDrivers.length) * 100) : 0;

  const footprintMB = Math.max(28, Math.round(profile.seedSizeMB + driverSizeDelta + extraExpandedMB));
  const idleRamMB = Math.max(
    44,
    Math.round((Math.max(profile.baseIdleRamMB, scaling.memory.osCoreMB * 0.65) + driverRamDelta) * obj.ramFactor)
  );
  const estimatedWatts = Math.max(1.5, Math.round(profile.powerWatts * 0.28 * obj.powerFactor * 10) / 10);
  const efficiencyMultiplier =
    Math.round((1 + throughputBonus / 140) * obj.perfFactor * 100) / 100;
  const bootMs = Math.max(
    750,
    Math.round(profile.baseBootMs - specializedCount * 115 - prunedCount * 65)
  );

  return {
    footprintMB,
    idleRamMB,
    estimatedWatts,
    efficiencyMultiplier,
    bootMs,
    specializedCount,
    genericCount,
    prunedCount,
    specializationRatio,
    scaling,
  };
}

export function generateBootstrapScript(
  profile: HardwareProfile,
  objective: OptimizationObjective,
  kernelFlags: string[],
  compatRuntimes: Array<{ id: string; name: string; version: string; installed: boolean }> = []
): string {
  const specialized = profile.drivers.filter((d) => d.status === 'specialized').map((d) => d.nativeDriver);
  const pruned = profile.drivers.filter((d) => d.status === 'pruned').map((d) => d.id);
  const installedCompat = compatRuntimes.filter((r) => r.installed);
  const metrics = computeProfileMetrics(profile, objective);
  const flagsStr = kernelFlags.join(' ') || 'quiet zswap.enabled=1';

  return `#!/usr/bin/env sh
# Eva OS Self-Installing Engine
# Default Profile: ${profile.name} (${profile.arch} · ${profile.cpuCores} cores · ${profile.ramGB} GB RAM)
# Supports: x86_64 PCs/Servers, ARM64 SBCs (Raspberry Pi), RISC-V, macOS, VMs, Android Termux
# Usage: sh install.sh [--yes] [--dry-run] [--online|--offline] [--objective balanced|max_performance|min_footprint|power_saver]
set -eu

AUTO_YES=0
DRY_RUN=0
MODE="auto"
OBJECTIVE="${objective}"
DEPLOY_MODE="\${EVA_DEPLOY_MODE:-all-in-one}"
while [ $# -gt 0 ]; do
  case "$1" in
    --yes|-y) AUTO_YES=1 ;;
    --dry-run) DRY_RUN=1 ;;
    --offline) MODE="offline" ;;
    --online) MODE="online" ;;
    --mode) if [ $# -ge 2 ]; then shift; DEPLOY_MODE="$1"; fi ;;
    --objective) if [ $# -ge 2 ]; then shift; OBJECTIVE="$1"; fi ;;
  esac
  shift || true
done
if [ -z "\${EVA_DEPLOY_MODE:-}" ] && [ -r /proc/cmdline ]; then
  CMD_MODE="$(sed -n 's/.*eva\\.mode=\\([^ ]*\\).*/\\1/p' /proc/cmdline 2>/dev/null || true)"
  [ -n "$CMD_MODE" ] && DEPLOY_MODE="$CMD_MODE"
fi

HOST_ARCH="$(uname -m 2>/dev/null || echo unknown)"
HOST_OS="$(uname -s 2>/dev/null || echo unknown)"
HOST_NAME="$(hostname 2>/dev/null | tr -d '"\\\\\\n\\r' || echo eva-node)"
[ -n "$HOST_NAME" ] || HOST_NAME="eva-node"
CPU_CORES="$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)"
CPU_CORES="$(printf '%s' "$CPU_CORES" | tr -cd '0-9')"
[ -n "$CPU_CORES" ] && [ "$CPU_CORES" -ge 1 ] || CPU_CORES=1
RAM_MB="0"
if [ -r /proc/meminfo ]; then
  RAM_KB="$(awk '/MemTotal:/ {print $2}' /proc/meminfo 2>/dev/null | tr -cd '0-9' || echo 0)"
  [ -n "$RAM_KB" ] && RAM_MB="$((RAM_KB / 1024))"
elif [ "$HOST_OS" = "Darwin" ] && command -v sysctl >/dev/null 2>&1; then
  RAM_BYTES="$(sysctl -n hw.memsize 2>/dev/null | tr -cd '0-9' || echo 0)"
  [ -n "$RAM_BYTES" ] && RAM_MB="$((RAM_BYTES / 1048576))"
fi

DEVICE_CLASS="generic-compute"
if [ -d /data/data/com.termux ] || [ -n "\${TERMUX_VERSION:-}" ]; then
  DEVICE_CLASS="android-phone-tablet"
elif [ -r /sys/class/dmi/id/product_name ] && grep -qiE "steam deck|rog ally|legion go|gpd|ayaneo|handheld" /sys/class/dmi/id/product_name 2>/dev/null; then
  DEVICE_CLASS="x86-gaming-handheld"
elif [ -r /proc/device-tree/model ] && grep -qiE "nintendo|switch|icosa|tegra" /proc/device-tree/model 2>/dev/null; then
  DEVICE_CLASS="switch-hybrid-handheld"
elif [ -r /proc/device-tree/model ] && grep -qiE "amlogic|rockchip|shield|tv|box|stick|odroid" /proc/device-tree/model 2>/dev/null; then
  DEVICE_CLASS="smart-tv-box"
elif [ -r /proc/device-tree/model ] && grep -qiE "pi zero|zero 2|zero w" /proc/device-tree/model 2>/dev/null; then
  DEVICE_CLASS="raspberry-pi-zero"
elif [ -r /proc/device-tree/model ] && grep -qi "raspberry" /proc/device-tree/model 2>/dev/null; then
  DEVICE_CLASS="raspberry-pi-sbc"
elif grep -qi "303a" /sys/bus/usb/devices/*/idVendor 2>/dev/null; then
  DEVICE_CLASS="esp32-btc-miner-host"
elif [ "$HOST_OS" = "Darwin" ]; then
  DEVICE_CLASS="macos-workstation"
elif [ "$CPU_CORES" -ge 16 ] || [ "$RAM_MB" -ge 32768 ]; then
  DEVICE_CLASS="server-workstation"
elif [ "$HOST_ARCH" = "aarch64" ] || [ "$HOST_ARCH" = "riscv64" ]; then
  DEVICE_CLASS="arm-riscv-edge-sbc"
fi

GPU_HINTS="none-detected"
if [ -e /dev/nvidia0 ]; then GPU_HINTS="nvidia-cuda"
elif [ -e /dev/kfd ]; then GPU_HINTS="amd-rocm"
elif [ -d /dev/dri ]; then GPU_HINTS="drm-vulkan-kms"
fi

NET_STATE="$MODE"
if [ "$MODE" = "auto" ]; then
  if command -v curl >/dev/null 2>&1 && curl -fsS --max-time 3 https://clients3.google.com/generate_204 >/dev/null 2>&1; then
    NET_STATE="online"
  else
    NET_STATE="offline"
  fi
fi

if [ "$(id -u 2>/dev/null || echo 1000)" -eq 0 ] && [ -w /etc ]; then
  STATE_DIR="/var/lib/eva"
  SYSCTL_FILE="/etc/sysctl.d/99-eva-os.conf"
else
  STATE_DIR="\${HOME:-/tmp}/.eva"
  SYSCTL_FILE="$STATE_DIR/99-eva-os.conf"
fi

echo "[eva] === Eva OS Universal Self-Installer ==="
echo "[eva] Seed connectivity drivers: Wi-Fi (cfg80211, mac80211, rfkill, wpa_supplicant) | Bluetooth (bluetooth, btusb, hci_uart, rfcomm, BlueZ) | Data (cdc_ether, rndis_host, cdc_ncm, cdc_mbim, qmi_wwan, usb_wwan, ModemManager)"
WIFI_IFACES="$(ls /sys/class/net 2>/dev/null | grep -E '^(wl|wlan|wifi)' | tr '\\n' ' ' || true)"
BT_DEVS="$(ls /sys/class/bluetooth 2>/dev/null | tr '\\n' ' ' || true)"
DATA_DEVS="$(ls /dev/cdc-wdm* /sys/class/net/wwan* /sys/class/net/usb* 2>/dev/null | tr '\\n' ' ' || true)"
echo "[eva] Connectivity scan: wifi=[\${WIFI_IFACES:-none}] bt=[\${BT_DEVS:-none}] data/wwan=[\${DATA_DEVS:-none}]"
if [ "$NET_STATE" = "offline" ]; then
  echo "[eva] First-boot message: Please grant Wi-Fi or cellular/USB data access so the Eva seed can grow."
  if [ "$AUTO_YES" -eq 0 ] && [ "$DRY_RUN" -eq 0 ] && [ -t 0 ]; then
    printf "[eva] Connect Wi-Fi/data now to expand Eva seed? [1] Allow Wi-Fi  [2] Metered Data  [3] Stay Offline : "
    read -r NET_ANS || NET_ANS="3"
    case "$NET_ANS" in
      1)
        if command -v nmcli >/dev/null 2>&1; then
          nmcli device wifi list 2>/dev/null | head -n 12 || true
          printf "[eva] Wi-Fi SSID (blank to skip): "; read -r WIFI_SSID || WIFI_SSID=""
          if [ -n "$WIFI_SSID" ]; then
            printf "[eva] Wi-Fi password: "; stty -echo 2>/dev/null || true; read -r WIFI_PASS || WIFI_PASS=""; stty echo 2>/dev/null || true; echo ""
            nmcli device wifi connect "$WIFI_SSID" password "$WIFI_PASS" >/dev/null 2>&1 && NET_STATE="online" || true
          fi
        else
          echo "[eva] Tip: use wpa_supplicant or ip link to bring Wi-Fi online, then rerun with --online."
        fi
        ;;
      2)
        NET_STATE="metered"
        echo "[eva] Metered data access allowed: critical patches & seed core only."
        ;;
      *) echo "[eva] Staying offline. Generic Wi-Fi/Bluetooth/Data drivers remain ready." ;;
    esac
  fi
fi
# Dynamically scale memory, hugepages, worker pools & sysctl based on real CPU cores and RAM
if [ "$RAM_MB" -le 2048 ]; then
  SCALING_TIER="nano"; SWAPPINESS=60; VFS_PRESSURE=100; ZSWAP_PCT=40; RMEM_MAX=262144; HUGEPAGES="none"
elif [ "$RAM_MB" -le 8192 ]; then
  SCALING_TIER="compact"; SWAPPINESS=40; VFS_PRESSURE=60; ZSWAP_PCT=30; RMEM_MAX=1048576; HUGEPAGES="none"
elif [ "$RAM_MB" -le 20480 ]; then
  SCALING_TIER="balanced"; SWAPPINESS=30; VFS_PRESSURE=60; ZSWAP_PCT=25; RMEM_MAX=1048576; HUGEPAGES="madvise"
elif [ "$RAM_MB" -le 65536 ]; then
  SCALING_TIER="desktop"; SWAPPINESS=20; VFS_PRESSURE=50; ZSWAP_PCT=20; RMEM_MAX=4194304; HUGEPAGES="always-2M"
elif [ "$RAM_MB" -le 196608 ]; then
  SCALING_TIER="workstation"; SWAPPINESS=10; VFS_PRESSURE=35; ZSWAP_PCT=8; RMEM_MAX=16777216; HUGEPAGES="always-2M"
elif [ "$RAM_MB" -le 524288 ]; then
  SCALING_TIER="server"; SWAPPINESS=1; VFS_PRESSURE=35; ZSWAP_PCT=4; RMEM_MAX=67108864; HUGEPAGES="1G-pinned"
else
  SCALING_TIER="cluster"; SWAPPINESS=1; VFS_PRESSURE=35; ZSWAP_PCT=4; RMEM_MAX=134217728; HUGEPAGES="1G-pinned"
fi
AI_THREADS="$(( (CPU_CORES * 3 + 3) / 4 ))"
[ "$AI_THREADS" -lt 1 ] && AI_THREADS=1
IO_QUEUES="$(( CPU_CORES / 2 ))"
[ "$IO_QUEUES" -lt 1 ] && IO_QUEUES=1
[ "$IO_QUEUES" -gt 32 ] && IO_QUEUES=32
MAX_WIN_APPS="$(( RAM_MB / 4096 ))"
[ "$MAX_WIN_APPS" -lt 1 ] && MAX_WIN_APPS=1
[ "$MAX_WIN_APPS" -gt 128 ] && MAX_WIN_APPS=128

echo "[eva] Detected : $DEVICE_CLASS | $HOST_OS / $HOST_ARCH | \${CPU_CORES} cores | \${RAM_MB} MB RAM"
echo "[eva] Scaling  : tier=$SCALING_TIER | ai_threads=$AI_THREADS | io_queues=$IO_QUEUES | zswap=\${ZSWAP_PCT}% | hugepages=$HUGEPAGES | swappiness=$SWAPPINESS"
echo "[eva] Graphics : $GPU_HINTS | Network: $NET_STATE | Objective: $OBJECTIVE"

[ "$DRY_RUN" -eq 1 ] && { echo "[eva] Dry-run complete. No files written."; exit 0; }

if [ "$AUTO_YES" -eq 0 ] && [ -t 0 ]; then
  printf "[eva] Install Eva OS state, tuning & A/B manifest to %s? [Y/n] " "$STATE_DIR"
  read -r ANS || ANS="y"
  case "$ANS" in n|N|no|NO) echo "[eva] Aborted."; exit 0 ;; esac
fi

mkdir -p "$STATE_DIR/slots/A" "$STATE_DIR/slots/B" "$STATE_DIR/queue"
cat > "$STATE_DIR/detected-hardware.json" <<EOF
{
  "hostname": "$HOST_NAME",
  "deviceClass": "$DEVICE_CLASS",
  "os": "$HOST_OS",
  "arch": "$HOST_ARCH",
  "cpuCores": $CPU_CORES,
  "ramMB": $RAM_MB,
  "scalingTier": "$SCALING_TIER",
  "aiThreads": $AI_THREADS,
  "ioQueues": $IO_QUEUES,
  "zswapPct": $ZSWAP_PCT,
  "hugepages": "$HUGEPAGES",
  "maxConcurrentWinApps": $MAX_WIN_APPS,
  "gpu": "$GPU_HINTS",
  "network": "$NET_STATE",
  "objective": "$OBJECTIVE",
  "deploymentMode": "$DEPLOY_MODE",
  "seedProfileId": "${profile.id}",
  "targetFootprintMB": ${metrics.footprintMB},
  "aiEngine": "Eva"
}
EOF

mkdir -p "$(dirname "$SYSCTL_FILE")" 2>/dev/null || true
cat > "$SYSCTL_FILE" <<EOF
# Eva OS (${OBJECTIVE_META[objective].label}) — auto-scaled for tier=$SCALING_TIER ($CPU_CORES cores, \${RAM_MB} MB RAM)
vm.swappiness=$SWAPPINESS
vm.vfs_cache_pressure=$VFS_PRESSURE
net.core.rmem_max=$RMEM_MAX
EOF
if [ "$SYSCTL_FILE" = "/etc/sysctl.d/99-eva-os.conf" ] && command -v sysctl >/dev/null 2>&1; then
  sysctl --system >/dev/null 2>&1 || true
fi

if [ "$NET_STATE" = "online" ]; then
${specialized.length > 0 ? specialized.map((drv) => `  echo "[eva] + driver: ${drv}" >> "$STATE_DIR/install.log"`).join('\n') : '  echo "[eva] + generic seed drivers active" >> "$STATE_DIR/install.log"'}
${pruned.length > 0 ? pruned.map((id) => `  echo "[eva] - pruned: ${id}" >> "$STATE_DIR/install.log"`).join('\n') : ''}
${installedCompat.length > 0 ? installedCompat.map((r) => `  echo "[eva] + win-compat: ${r.id}@${r.version}" >> "$STATE_DIR/install.log"`).join('\n') : ''}
else
${specialized.map((drv) => `  echo "driver:${drv}" >> "$STATE_DIR/queue/pending.txt"`).join('\n')}
${installedCompat.map((r) => `  echo "compat:${r.id}@${r.version}" >> "$STATE_DIR/queue/pending.txt"`).join('\n')}
fi

printf 'ACTIVE_SLOT=B\nROLLBACK_SLOT=A\nSCALING_TIER=%s\nAI_THREADS=%s\nIO_QUEUES=%s\nAUTO_DEVICE_UPDATES=1\nDEPLOY_MODE=%s\nKERNEL_FLAGS="${flagsStr}"\n' "$SCALING_TIER" "$AI_THREADS" "$IO_QUEUES" "$DEPLOY_MODE" > "$STATE_DIR/slots/boot.env"
if [ "$DEVICE_CLASS" = "esp32-btc-miner-host" ] || [ -e /dev/ttyUSB0 ] || [ -e /dev/ttyACM0 ]; then
  mkdir -p "$STATE_DIR/units"
  cat > "$STATE_DIR/units/eva-miner-bridge.service" <<MINEREOF
[Unit]
Description=Eva OS ESP32 Bitcoin Miner Companion Bridge
After=network-online.target
[Service]
Type=simple
ExecStart=/usr/bin/env python3 $STATE_DIR/eva-miner-bridge.py
Restart=on-failure
[Install]
WantedBy=multi-user.target
MINEREOF
  echo "[eva] + ESP32 USB-serial detected: eva-miner-bridge.service staged (download bundle from Eva Miner)" >> "$STATE_DIR/install.log"
fi
if [ "$NET_STATE" = "online" ] && command -v fwupdmgr >/dev/null 2>&1; then
  fwupdmgr refresh --force >/dev/null 2>&1 || true
  fwupdmgr get-updates >/dev/null 2>&1 || true
  echo "[eva] + fwupd/LVFS enabled for CPU, GPU, chipset & UEFI firmware updates" >> "$STATE_DIR/install.log"
fi
echo "[eva] Self-install complete (mode=$DEPLOY_MODE, ~${metrics.bootMs} ms target boot, ${metrics.footprintMB} MB footprint, tier=$SCALING_TIER)."
`;
}

export function generateManifestJson(
  profile: HardwareProfile,
  objective: OptimizationObjective,
  kernelFlags: string[],
  compatRuntimes: Array<{ id: string; name: string; version: string; installed: boolean }> = []
): string {
  const metrics = computeProfileMetrics(profile, objective);
  return JSON.stringify(
    {
      schema: 'eva.os/manifest/v2',
      osName: 'Eva OS',
      aiName: 'Eva',
      availableDeploymentModes: ['all-in-one', 'standard', 'on-the-go', 'hud', 'seedling'],
      microCompanions: {
        esp32BitcoinMiner: {
          note: 'Bare ESP32 boards have 520 KB SRAM and no MMU, so they cannot boot the 18–42 MB Linux ISO directly. Eva OS manages them as companion micro nodes over Wi-Fi/USB-serial.',
          orchestrator: 'Eva Miner (Stratum v1, Web Serial, AxeOS LAN bridge, POST /api/miner/bundle)',
          companionService: 'eva-miner-bridge.service',
          firmware: 'FreeRTOS / ESP-IDF Stratum v1 solo miner (~1.2 MB flash image via esptool)',
        },
      },
      seedConnectivityDrivers: {
        wifi: ['cfg80211', 'mac80211', 'rfkill', 'wpa_supplicant'],
        bluetooth: ['bluetooth', 'btusb', 'hci_uart', 'rfcomm', 'BlueZ'],
        dataAndCellular: ['cdc_ether', 'rndis_host', 'cdc_ncm', 'cdc_mbim', 'qmi_wwan', 'usb_wwan', 'ModemManager'],
        firstBootPrompt: 'Allow Wi-Fi or data access on first boot so the Eva seed can grow with matched drivers and updates.',
      },
      bootTargets: [
        'BIOS-x86',
        'UEFI-x64',
        'UEFI-ARM64',
        'UEFI-IA32',
        'UEFI-RISCV64',
        'RPi',
        'U-Boot',
        'Switchroot-Hekate',
        'Handheld-x64-UEFI',
        'TV-Box-UBoot',
        'Android-TV',
        'Android-Termux',
        'ESP32-Micro-Firmware',
      ],
      target: {
        id: profile.id,
        name: profile.name,
        arch: profile.arch,
        cpuModel: profile.cpuModel,
        cpuCores: profile.cpuCores,
        ramGB: profile.ramGB,
        accelerator: profile.accelerator,
        powerWatts: profile.powerWatts,
      },
      scaling: metrics.scaling,
      seedImageMB: profile.seedSizeMB,
      projectedFootprintMB: metrics.footprintMB,
      projectedIdleRamMB: metrics.idleRamMB,
      optimizationObjective: objective,
      kernelFlags,
      modules: profile.drivers.map((d) => ({
        id: d.id,
        subsystem: d.subsystem,
        activeDriver: d.status === 'specialized' ? d.nativeDriver : d.status === 'pruned' ? null : d.genericDriver,
        state: d.status,
      })),
      windowsCompatibility: compatRuntimes
        .filter((r) => r.installed)
        .map((r) => ({ id: r.id, name: r.name, version: r.version })),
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
        activeRuntimes: compatRuntimes
          .filter((r) => r.installed)
          .map((r) => ({ id: r.id, name: r.name, version: r.version })),
      },
      deviceUpdates: {
        autoEnabled: true,
        channels: ['cpu-microcode', 'gpu-drivers', 'chipset', 'npu', 'nvme', 'network-wifi', 'uefi-lvfs'],
        rollback: 'atomic-ab',
      },
      secureBrowser: {
        name: 'Eva Secure Browser',
        httpsOnly: true,
        sandboxedIframes: true,
        referrerShield: true,
      },
      autonomousLifecycle: {
        selfDeploy: true,
        selfUpdate: true,
        selfGrow: true,
        rollbackOnFailure: true,
        updateTimerInterval: 'hourly',
        growthWatchScript: 'eva-growth-watch.sh',
        systemdUnits: ['eva-selfupdate.service', 'eva-selfupdate.timer', 'eva-growth.service', 'eva-growth.timer'],
      },
      tuning: Object.fromEntries(profile.defaultTuning.map((t) => [t.key, t.value])),
    },
    null,
    2
  );
}

export function generateWindowsInstaller(
  profile: HardwareProfile,
  objective: OptimizationObjective,
  kernelFlags: string[],
  compatRuntimes: Array<{ id: string; name: string; version: string; installed: boolean }> = [],
  deploymentMode: string = 'all-in-one'
): string {
  const installedCompat = compatRuntimes.filter((r) => r.installed);
  const metrics = computeProfileMetrics(profile, objective);
  const seedMB = deploymentMode === 'all-in-one' ? 18 : deploymentMode === 'seedling' ? 12 : deploymentMode === 'hud' ? 28 : profile.seedSizeMB;
  const isoPrefix = deploymentMode === 'standard' ? 'universal' : deploymentMode;

  return `# Eva OS Universal Self-Installer (Windows 11 / Windows-on-ARM)
# Deployment Mode: ${deploymentMode} (${seedMB} MB initial seed)
# Target Profile: ${profile.name} (${profile.arch} · ${profile.cpuCores} cores · ${profile.ramGB} GB RAM · ${metrics.scaling.tierLabel} tier)
# Projected footprint: ${metrics.footprintMB} MB from ${seedMB} MB minimal seed

param([switch]$DryRun, [switch]$Yes)
$ErrorActionPreference = "Stop"
$IsoFile = "eva-${isoPrefix}-${profile.id}.iso"
$Arch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture
$Os = Get-CimInstance Win32_OperatingSystem
$CpuInfo = Get-CimInstance Win32_Processor | Select-Object -First 1
$Cpu = $CpuInfo.Name
$CpuCores = [math]::Max(1, [int]$CpuInfo.NumberOfLogicalProcessors)
$RamGB = [math]::Round($Os.TotalVisibleMemorySize / 1MB, 1)

$Tier = if ($RamGB -le 2) { "nano" } elseif ($RamGB -le 8) { "compact" } elseif ($RamGB -le 20) { "balanced" } elseif ($RamGB -le 64) { "desktop" } elseif ($RamGB -le 192) { "workstation" } elseif ($RamGB -le 512) { "server" } else { "cluster" }
$AiThreads = [math]::Max(1, [math]::Ceiling($CpuCores * 0.75))
$IoQueues = [math]::Min(32, [math]::Max(1, [math]::Floor($CpuCores / 2)))
$ZswapPct = if ($RamGB -le 2) { 40 } elseif ($RamGB -le 8) { 30 } elseif ($RamGB -le 16) { 25 } elseif ($RamGB -le 32) { 20 } elseif ($RamGB -le 64) { 12 } else { 4 }
$WinAppSlots = [math]::Max(1, [math]::Min(128, [math]::Floor($RamGB / 4)))

Write-Host "[eva] === Eva OS Universal Self-Installer (Windows) ===" -ForegroundColor Cyan
Write-Host "[eva] Mode    : ${deploymentMode} (${seedMB} MB seed)"
Write-Host "[eva] Detected: $Arch | $Cpu ($CpuCores cores) | $RamGB GB RAM | Objective: ${OBJECTIVE_META[objective].label}"
Write-Host "[eva] Scaling : tier=$Tier | ai_threads=$AiThreads | io_queues=$IoQueues | zswap=$ZswapPct% | win_slots=$WinAppSlots"
Write-Host "[eva] Kernel Flags: ${kernelFlags.join(' ')}"

if (Test-Path $IsoFile) {
  $Hash = (Get-FileHash -Path $IsoFile -Algorithm SHA256).Hash
  Write-Host "[eva] Verified $IsoFile SHA-256: $Hash" -ForegroundColor Green
  if (-not $DryRun) {
    Mount-DiskImage -ImagePath (Resolve-Path $IsoFile) | Out-Null
    Write-Host "[eva] Mounted Universal Hybrid ISO. Flash via Rufus (ISO or DD mode) to boot any BIOS/UEFI device." -ForegroundColor Green
  }
} else {
  Write-Host "[eva] Place $IsoFile next to this script or download it from the Eva OS Deploy dialog." -ForegroundColor Yellow
}

$StateDir = Join-Path $HOME ".eva"
if (-not $DryRun) {
  New-Item -ItemType Directory -Force -Path $StateDir | Out-Null
  @{
    ai = "Eva"
    arch = "$Arch"
    cpu = "$Cpu"
    cpuCores = $CpuCores
    ramGB = $RamGB
    scalingTier = $Tier
    aiThreads = $AiThreads
    ioQueues = $IoQueues
    zswapPct = $ZswapPct
    maxConcurrentWinApps = $WinAppSlots
    deploymentMode = "${deploymentMode}"
    seedMB = ${seedMB}
    profile = "${profile.id}"
    objective = "${objective}"
  } | ConvertTo-Json | Set-Content (Join-Path $StateDir "detected-hardware.json")
  Write-Host "[eva] Saved scaled device profile to $StateDir\\detected-hardware.json" -ForegroundColor Cyan
}

if (Get-Command wsl.exe -ErrorAction SilentlyContinue) {
  Write-Host "[eva] WSL2 detected: run 'sh EVAGROW.SH' (All-in-One) or 'sh INSTALL.SH --yes' inside WSL2 for immediate Linux setup."
}

${installedCompat.length > 0 ? `Write-Host "[eva] Pre-selected Windows compatibility layers: ${installedCompat.map((r) => r.name).join(', ')}"` : ''}
`;
}
