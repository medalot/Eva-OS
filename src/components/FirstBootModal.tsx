import { Wifi, Cable, Radio, WifiOff, Bluetooth, Signal, Sprout, ArrowRight } from 'lucide-react';
import type { ConnectivityMode, HardwareProfile } from '../types.ts';
import { GENERIC_CONNECTIVITY_DRIVERS } from '../data/presets.ts';
import { LanguageSelector, useI18n } from '../i18n/index.tsx';

interface FirstBootModalProps {
  open: boolean;
  profile: HardwareProfile;
  connectivity: ConnectivityMode;
  onChoose: (mode: ConnectivityMode) => void;
}

export function FirstBootModal({
  open,
  profile,
  connectivity,
  onChoose,
}: FirstBootModalProps) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[960] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eva-firstboot-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-[#121923] border border-slate-300/80 dark:border-slate-700/80 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#0067C0] dark:text-[#60A5FA]">
              <Sprout className="w-4 h-4" />
              <span>{t.firstBoot.badge}</span>
            </div>
            <LanguageSelector compact />
          </div>
          <h2
            id="eva-firstboot-title"
            className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100"
          >
            {t.firstBoot.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.firstBoot.bodyPrefix}{' '}
            <strong className="text-slate-900 dark:text-slate-100">{profile.name}</strong>{' '}
            {t.firstBoot.bodySuffix}
          </p>
        </div>

        {/* Baseline generic connectivity drivers included in the seed */}
        <div className="px-6 py-4 space-y-3 overflow-y-auto">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.firstBoot.driversHeading}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {GENERIC_CONNECTIVITY_DRIVERS.map((drv) => {
              const Icon =
                drv.id === 'generic-wifi'
                  ? Wifi
                  : drv.id === 'generic-ethernet'
                    ? Cable
                    : drv.id === 'generic-bt'
                      ? Bluetooth
                      : Signal;
              const drvLabel =
                drv.id === 'generic-wifi'
                  ? t.firstBoot.wifiLabel
                  : drv.id === 'generic-ethernet'
                    ? t.firstBoot.ethernetLabel
                    : drv.id === 'generic-bt'
                      ? t.firstBoot.btLabel
                      : t.firstBoot.dataLabel;
              return (
                <div
                  key={drv.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Icon className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
                    <span>{drvLabel}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 leading-snug break-words">
                    {drv.modules.join(', ')}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {drv.summary}
                  </p>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            In this web console, Ethernet/Wi-Fi/data choices configure Eva OS connectivity policy using your browser&apos;s network link, followed by a quick interactive tour of each device and system option. On bare-metal hardware, <span className="font-mono">EVAGROW.SH</span> and <span className="font-mono">INSTALL.SH</span> detect wired Ethernet carrier links and bring up DHCP via <span className="font-mono">nmcli</span>, <span className="font-mono">dhclient</span>, <span className="font-mono">udhcpc</span>, or <span className="font-mono">systemd-networkd</span>, plus Wi-Fi/cellular via <span className="font-mono">wpa_supplicant</span> or <span className="font-mono">ModemManager</span>.
          </p>
        </div>

        {/* Action Choices */}
        <div className="px-6 py-4 bg-slate-50/90 dark:bg-[#0D131C]/80 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onChoose('online')}
            className="flex flex-col items-start justify-between gap-2 p-3.5 rounded-lg bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-left transition-colors"
          >
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-1.5">
                <Cable className="w-4 h-4" />
                <Wifi className="w-3.5 h-3.5 opacity-90" />
              </div>
              <ArrowRight className="w-3.5 h-3.5 opacity-80" />
            </div>
            <div>
              <div className="text-xs font-semibold">{t.firstBoot.allowWifi}</div>
              <div className="text-[11px] opacity-85 mt-0.5">
                {t.firstBoot.allowWifiSub}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChoose('metered')}
            className={`flex flex-col items-start justify-between gap-2 p-3.5 rounded-lg border text-left transition-colors ${
              connectivity === 'metered'
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400/70 text-slate-900 dark:text-slate-100'
                : 'bg-white dark:bg-slate-800/70 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
            }`}
          >
            <Radio className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <div>
              <div className="text-xs font-semibold">{t.firstBoot.allowMetered}</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                {t.firstBoot.allowMeteredSub}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChoose('offline')}
            className="flex flex-col items-start justify-between gap-2 p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-left transition-colors"
          >
            <WifiOff className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <div>
              <div className="text-xs font-semibold">{t.firstBoot.stayOffline}</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                {t.firstBoot.stayOfflineSub}
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
