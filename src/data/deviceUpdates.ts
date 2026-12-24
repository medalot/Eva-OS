import type { DeviceFirmwarePackage, DeviceUpdateCategory, HardwareProfile } from '../types.ts';

export const DEVICE_CATEGORY_LABELS: Record<DeviceUpdateCategory, string> = {
  cpu: 'CPU & Microcode',
  gpu: 'GPU & Compute',
  chipset: 'Chipset & Bus',
  storage: 'NVMe / Storage',
  network: 'Network, Wi-Fi & Ethernet',
  firmware: 'UEFI / BIOS',
  npu: 'NPU / AI',
  audio: 'Audio / DSP',
};

function makePkg(
  id: string,
  component: string,
  category: DeviceUpdateCategory,
  vendor: string,
  currentVersion: string,
  availableVersion: string,
  sizeMB: number,
  severity: DeviceFirmwarePackage['severity'],
  releaseNotes: string,
  rebootRequired: boolean,
  signatureId: string,
  status: DeviceFirmwarePackage['status'] = 'update_available'
): DeviceFirmwarePackage {
  return {
    id,
    component,
    category,
    vendor,
    currentVersion,
    availableVersion,
    sizeMB,
    severity,
    status,
    releaseNotes,
    rebootRequired,
    signatureId,
    lastChecked: 'Just now',
  };
}

export function buildDeviceUpdatesForProfile(profile: HardwareProfile): DeviceFirmwarePackage[] {
  const p = profile.id;

  if (p === 'rpi-5-8gb') {
    return [
      makePkg('fw-cpu-rpi', 'BCM2712 SoC Firmware & EEPROM', 'cpu', 'Raspberry Pi Ltd', '2025.09.18', '2025.12.04', 4, 'security', 'Improves Cortex-A76 idle voltage stability and NVMe boot speed.', true, 'sha256:8f4a…29c1'),
      makePkg('fw-gpu-rpi', 'VideoCore VII V3D / Mesa Vulkan', 'gpu', 'Broadcom / Mesa', '24.2.4', '25.0.2', 28, 'performance', 'Faster Vulkan 1.2 shader compilation and smoother compositor frame pacing.', false, 'sha256:31bc…e440'),
      makePkg('fw-chip-rpi', 'RP1 Southbridge I/O Controller', 'chipset', 'Raspberry Pi Ltd', '1.4.2', '1.5.0', 2, 'stability', 'Fixes rare USB3/PCIe interrupt drops under sustained load.', false, 'sha256:7d12…0fa3'),
      makePkg('fw-net-rpi', 'Cypress CYW43455 Wi-Fi / BT Firmware', 'network', 'Infineon', '7.45.241', '7.45.265', 6, 'security', 'Patches WPA3 handshake edge case and improves 5 GHz roaming.', false, 'sha256:a9c3…511e'),
      makePkg('fw-sto-rpi', 'PCIe Gen 2 NVMe Controller Bridge', 'storage', 'Generic NVMe', '2.1.0', '2.1.0', 1, 'stability', 'Verified current on Slot A.', false, 'sha256:44de…8b02', 'up_to_date'),
    ];
  }

  if (p === 'mobile-phone-arm64' || p === 'tablet-arm64') {
    const isTab = p === 'tablet-arm64';
    return [
      makePkg(`fw-cpu-${p}`, isTab ? 'ARM64 SoC Microcode & EAS Tables' : 'ARMv9 SoC Microcode & PMIC', 'cpu', 'SoC Vendor / Eva', '3.12.0', '3.14.1', 8, 'performance', 'Refines Energy-Aware Scheduling tables for cooler sustained multitasking.', true, 'sha256:5c81…b20f'),
      makePkg(`fw-gpu-${p}`, isTab ? 'LTPO 120Hz GPU / Turnip Vulkan 1.3' : 'Adreno Turnip Vulkan 1.3 Stack', 'gpu', 'Mesa Freedreno', '24.3.1', '25.0.2', 36, 'performance', 'Boosts DXVK/Winlator translation speed and cuts GPU power draw.', false, 'sha256:19aa…72d4'),
      makePkg(`fw-npu-${p}`, isTab ? 'Neural Engine DSP Firmware' : 'Hexagon NPU FastRPC Firmware', 'npu', 'Silicon Vendor', '4.8.1', '4.9.3', 18, 'performance', 'Adds faster INT4 kernel dispatch for on-device Eva inference.', false, 'sha256:e2f0…93a8'),
      makePkg(`fw-chip-${p}`, isTab ? 'USB4 / Dock & Stylus Hub Firmware' : 'PMIC & USB-C PD Controller', 'chipset', 'Platform Firmware', '1.9.4', '2.0.1', 3, 'stability', isTab ? 'Smoother external monitor handoff and lower stylus jitter.' : 'Safer fast-charge thermal curve and lower standby drain.', true, 'sha256:04bd…c117'),
      makePkg(`fw-net-${p}`, isTab ? 'Wi-Fi 6E & Bluetooth 5.3 Firmware' : '5G Modem & Wi-Fi 7 Firmware', 'network', 'Qualcomm / OpenFW', '6.2.11', '6.3.0', 22, 'security', 'Security fixes for cellular/Wi-Fi baseband and faster reconnects.', false, 'sha256:9b55…4d92'),
      makePkg(`fw-aud-${p}`, isTab ? 'Quad Speaker Spatial DSP' : 'Audio DSP & Haptics', 'audio', 'Cirrus / TI', '1.3.0', '1.3.0', 2, 'stability', 'Up to date.', false, 'sha256:2f7e…6a01', 'up_to_date'),
    ];
  }

  if (p === 'switch-handheld-arm64') {
    return [
      makePkg('fw-cpu-sw', 'Tegra X1+ Boot & Hekate/Switchroot Loader', 'cpu', 'Switchroot / OpenFW', '6.1.1', '6.2.2', 6, 'stability', 'Improves docked vs handheld clock scaling and deep-sleep resume.', true, 'sha256:1b42…d09a'),
      makePkg('fw-gpu-sw', 'Nouveau / NVK Maxwell Vulkan Driver', 'gpu', 'Mesa NVK', '24.3.0', '25.0.2', 32, 'performance', 'Smoother Vulkan shader caching for indie Linux and Wine/Box64 titles.', false, 'sha256:4f11…a8e3'),
      makePkg('fw-chip-sw', 'Joy-Con Rail & HD Rumble HID Firmware', 'chipset', 'hid-nintendo', '1.8.0', '1.9.1', 3, 'stability', 'Reduces Bluetooth reconnect delay after waking from handheld sleep.', false, 'sha256:7c88…3f10'),
      makePkg('fw-net-sw', 'Broadcom Wi-Fi / BT Coexistence FW', 'network', 'OpenFW', '7.45.206', '7.45.241', 5, 'security', 'Improves controller stability while downloading game/OS updates.', false, 'sha256:9e31…66c4'),
    ];
  }

  if (p === 'pc-handheld-x64') {
    return [
      makePkg('fw-cpu-hh', 'AMD Ryzen APU Microcode & P-State', 'cpu', 'AMD', '2025.08.14', '2025.12.10', 10, 'security', 'Improves efficiency at 7W–15W battery TDP and standby drain.', true, 'sha256:6d90…b412'),
      makePkg('fw-gpu-hh', 'Radeon RDNA 3 RADV / Mesa Vulkan 1.3', 'gpu', 'AMD / Mesa', '24.3.2', '25.0.2', 112, 'performance', 'Faster Proton, DXVK, and VKD3D-Proton shader pacing with VRR fixes.', false, 'sha256:a218…9f04'),
      makePkg('fw-chip-hh', 'Handheld Gamepad, Gyro & EC Firmware', 'chipset', 'OEM / InputPlumber', '1.14.0', '1.16.2', 4, 'stability', 'Tighter thumbstick deadzones, fan curve tuning, and cleaner dock handoff.', true, 'sha256:c532…71ee'),
      makePkg('fw-uefi-hh', 'UEFI / BIOS Capsule (LVFS)', 'firmware', 'fwupd / OEM', '1.08', '1.10', 28, 'security', 'Signed security capsule and improved USB4 dock charging negotiation.', true, 'sha256:e105…2a8c'),
      makePkg('fw-net-hh', 'Wi-Fi 6E & Bluetooth 5.3 Firmware', 'network', 'MediaTek / Intel', '2025.07', '2025.11', 8, 'security', 'Lower wireless audio latency and improved roaming between rooms.', false, 'sha256:34fe…8c19'),
    ];
  }

  if (p === 'smart-tv-box-arm64') {
    return [
      makePkg('fw-gpu-tv', '4K60 AV1 / HEVC V4L2 Decode Stack', 'gpu', 'Mesa / OpenVPU', '24.2.9', '25.0.2', 26, 'performance', 'Drops 4K60 HDR10+ frame pacing jitter and lowers living-room box heat.', false, 'sha256:88ad…05b7'),
      makePkg('fw-chip-tv', 'HDMI-CEC & IR/BT Voice Remote Bridge', 'chipset', 'Linux CEC / BlueZ', '2.3.1', '2.4.0', 3, 'stability', 'Fixes TV power-sync wake edges and faster soundbar eARC handshake.', false, 'sha256:52bc…9d44'),
      makePkg('fw-uefi-tv', 'U-Boot / SoC Bootloader Firmware', 'firmware', 'U-Boot / Vendor', '2025.04', '2025.10', 7, 'security', 'Improves signed A/B boot fallback on SD/eMMC TV boxes.', true, 'sha256:71c2…e60f'),
      makePkg('fw-net-tv', 'Gigabit LAN & Wi-Fi 6 Streaming FW', 'network', 'Realtek / Broadcom', '1.9.2', '1.10.1', 6, 'security', 'Stabilizes high-bitrate 4K streams and Cast/AirPlay discovery.', false, 'sha256:29ef…40a1'),
    ];
  }

  if (p === 'esp32-btc-miner') {
    return [
      makePkg('fw-miner-esp', 'Eva Micro Stratum v1 / NerdMiner FW', 'firmware', 'Eva Micro / OpenBTC', '1.6.3', '1.8.1', 1, 'performance', 'Optimized dual-core SHA-256 midstate loop (~350 KH/s–1 MH/s at ~1 W) with signed Wi-Fi OTA.', true, 'sha256:b42e…91c0'),
      makePkg('fw-net-esp', 'ESP-IDF Wi-Fi & TLS Stack', 'network', 'Espressif / ESP-IDF', '5.2.2', '5.3.1', 1, 'security', 'Patches 2.4 GHz Wi-Fi reconnect edge cases and hardens captive-portal TLS handling.', true, 'sha256:6a17…3df8'),
      makePkg('fw-lcd-esp', 'ST7789 / ILI9341 LCD Driver (CYD)', 'gpu', 'OpenDisplay', '2.1.0', '2.2.4', 1, 'stability', 'Smoother 1s live hashrate rendering and lower SPI bus contention on ESP32-2432S028 boards.', false, 'sha256:0d93…5e2a'),
      makePkg('fw-asic-esp', 'Optional BM1366 / BM1370 ASIC Tuner (Bitaxe)', 'npu', 'OpenMiner / Bitaxe', '2.4.0', '2.6.2', 1, 'performance', 'Refines voltage/frequency autotune and PWM fan safety cutoffs for ~500 GH/s–1.2 TH/s ASIC boards.', true, 'sha256:f81c…44b6'),
    ];
  }

  if (p === 'desktop-tower-x64') {
    return [
      makePkg('fw-cpu-dsk', 'CPU Microcode (AMD/Intel Combined)', 'cpu', 'AMD / Intel', '2025.08.14', '2025.12.10', 11, 'security', 'Latest speculative execution mitigations and boost clock curve updates.', true, 'sha256:73c4…e810'),
      makePkg('fw-gpu-dsk', 'Discrete GPU Driver & GSP Firmware', 'gpu', 'NVIDIA / AMD / Mesa', '565.77 / 24.3', '570.86 / 25.0', 185, 'performance', 'Major Vulkan 1.3, DXVK/VKD3D-Proton shader cache, and raytracing gains.', false, 'sha256:c41e…02b9'),
      makePkg('fw-chip-dsk', 'Motherboard Chipset & SMBus Drivers', 'chipset', 'AMD / Intel', '6.05.28', '6.10.17', 14, 'stability', 'Updates PCIe lane power management, USB4, and 3D V-Cache/P-core scheduling.', true, 'sha256:6b20…f184'),
      makePkg('fw-uefi-dsk', 'UEFI / BIOS Capsule (LVFS)', 'firmware', 'OEM / fwupd', 'F22', 'F24 (AGESA/ME)', 32, 'security', 'Signed Secure Boot dbx revocation update and DDR5 memory training fixes.', true, 'sha256:d8a7…15cc'),
      makePkg('fw-sto-dsk', 'Gen 4 NVMe Controller Firmware', 'storage', 'NVMe Vendor', '2B2QFXO7', '3B2QFXO7', 5, 'stability', 'Fixes rare trim latency spike under heavy Windows game installs.', false, 'sha256:90f1…3a7d'),
      makePkg('fw-net-dsk', '2.5GbE LAN & Wi-Fi 6E Firmware', 'network', 'Intel / Realtek', '0.59-14', '0.63-18', 9, 'security', 'Improves Wake-on-LAN stability and patches Wi-Fi 6E roaming bugs.', false, 'sha256:4e99…84c2'),
      makePkg('fw-aud-dsk', 'HD Audio & PipeWire DSP Profiles', 'audio', 'Realtek / PipeWire', '1.2.4', '1.2.4', 3, 'stability', 'Up to date.', false, 'sha256:15ab…9d05', 'up_to_date'),
    ];
  }

  if (p === 'workstation-tower-x64') {
    return [
      makePkg('fw-cpu-ws', 'Threadripper / Xeon W Microcode', 'cpu', 'AMD / Intel', '2025.07.01', '2025.12.10', 16, 'security', 'Addresses workstation CCD power delivery and ECC scrub telemetry.', true, 'sha256:f2a8…77d1'),
      makePkg('fw-gpu-ws', 'Workstation GPU Pro Driver & CUDA/OptiX', 'gpu', 'NVIDIA / AMD', '550.127', '570.86 Pro', 260, 'performance', 'Certified CAD/3D stability plus faster FP16/BF16 local AI inference.', false, 'sha256:88c2…61fa'),
      makePkg('fw-chip-ws', 'WRX90 / W790 Chipset & IOMMU', 'chipset', 'AMD / Intel', '6.02.11', '6.10.17', 19, 'stability', 'Improves PCIe Gen 5 lane integrity and VFIO GPU passthrough groups.', true, 'sha256:2d77…b3c0'),
      makePkg('fw-uefi-ws', 'UEFI / BMC & TPM 2.0 Firmware', 'firmware', 'LVFS / fwupd', '1.4.0', '1.6.2', 42, 'security', 'Updates TPM 2.0 PCR bank security and remote management TLS stack.', true, 'sha256:56e1…0c44'),
      makePkg('fw-sto-ws', 'Dual Gen 5 NVMe RAID Controller', 'storage', 'NVMe Vendor', '5.0.14', '5.1.02', 7, 'performance', 'Improves sustained multi-GB/s sequential write consistency.', false, 'sha256:aa19…d83e'),
      makePkg('fw-net-ws', '10GbE SFP+ NIC & Wi-Fi 7 Firmware', 'network', 'Aquantia / Intel', '3.1.88', '3.2.10', 12, 'performance', 'Reduces jumbo-frame interrupt overhead during NAS and render transfers.', false, 'sha256:0f82…e613'),
    ];
  }

  if (p === 'gpu-rack-server') {
    return [
      makePkg('fw-cpu-srv', 'Dual EPYC 9354 Microcode & SEV-SNP', 'cpu', 'AMD', '2025.09.02', '2025.12.10', 22, 'security', 'Critical confidential-compute attestation update and NUMA power fixes.', true, 'sha256:1c94…fa21'),
      makePkg('fw-gpu-srv', 'Enterprise GPU Fabric & GSP Firmware', 'gpu', 'NVIDIA / AMD', '550.90.07', '570.86.10', 420, 'performance', 'Faster FP8 tensor collectives and peer-to-peer NVLink/PCIe stability.', false, 'sha256:b03d…41e9'),
      makePkg('fw-chip-srv', 'Server Chipset, CXL & PCIe Retimer', 'chipset', 'AMD / Broadcom', '2.18.0', '2.21.4', 18, 'stability', 'Improves Gen 5 PCIe error recovery under sustained HBM3 DMA load.', true, 'sha256:7f11…c802'),
      makePkg('fw-uefi-srv', 'BMC Redfish / UEFI / TPM 2.0 Capsule', 'firmware', 'OEM / LVFS', '3.40.1', '3.44.0', 54, 'security', 'Patches IPMI/Redfish auth advisory and refreshes dbx boot signatures.', true, 'sha256:64de…99b1'),
      makePkg('fw-net-srv', 'Dual 100GbE RDMA / RoCEv2 NIC FW', 'network', 'Mellanox / NVIDIA', '28.39.2048', '28.43.1014', 34, 'performance', 'Lowers all-reduce tail latency and updates congestion control.', false, 'sha256:38ab…52d0'),
      makePkg('fw-sto-srv', '4× Gen 5 NVMe Array Firmware', 'storage', 'Enterprise NVMe', '1.08.3', '1.11.0', 12, 'stability', 'Improves thermal throttling grace period on heavy checkpoint writes.', false, 'sha256:ec20…74a7'),
    ];
  }

  // edge-workstation, live-host, custom devices
  return [
    makePkg(`fw-cpu-${p}`, `${profile.arch.toUpperCase()} CPU Microcode`, 'cpu', 'Silicon Vendor', '2025.08.01', '2025.12.10', 9, 'security', `Latest security and scheduler tuning updates for ${profile.cpuModel}.`, true, 'sha256:4a21…18fe'),
    makePkg(`fw-gpu-${p}`, 'Integrated GPU / Vulkan Compute Driver', 'gpu', 'Mesa / Vendor', '24.2.8', '25.0.2', 48, 'performance', `Improves Vulkan compute and accelerated display output for ${profile.name}.`, false, 'sha256:93c0…d412'),
    makePkg(`fw-npu-${p}`, 'NPU / AI Accelerator Firmware', 'npu', 'Silicon Vendor', '1.7.0', '1.8.4', 16, 'performance', 'Boosts quantized vector throughput at lower idle power draw.', false, 'sha256:1d55…7a08'),
    makePkg(`fw-chip-${p}`, 'Platform Chipset & ACPI / SMBus', 'chipset', 'OEM / Kernel', '4.11.2', '4.13.0', 10, 'stability', 'Refines thermal limits, sleep states, and USB/PCIe lane power gating.', true, 'sha256:e704…22c9'),
    makePkg(`fw-uefi-${p}`, 'UEFI / System Firmware (LVFS)', 'firmware', 'fwupd / LVFS', '2.0.14', '2.1.0', 24, 'security', 'Signed firmware security capsule and Secure Boot revocation database.', true, 'sha256:5f88…6b1a'),
    makePkg(`fw-net-${p}`, 'Network & Wireless Firmware', 'network', 'OpenFW / Vendor', '2025.06', '2025.11', 8, 'security', 'Patches packet-handling advisories and improves throughput stability.', false, 'sha256:0c31…f9d7'),
    makePkg(`fw-sto-${p}`, 'NVMe / Block Controller Firmware', 'storage', 'Storage Vendor', '1.4.2', '1.4.2', 3, 'stability', 'Verified up to date.', false, 'sha256:82be…4e10', 'up_to_date'),
  ];
}
