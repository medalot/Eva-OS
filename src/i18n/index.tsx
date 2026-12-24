import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Globe } from 'lucide-react';

export type LanguageCode = 'en' | 'es' | 'fr' | 'de' | 'zh' | 'ja' | 'pt' | 'ar';

export interface LanguageOption {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  posixLocale: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', posixLocale: 'en_US.UTF-8', dir: 'ltr' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', posixLocale: 'es_ES.UTF-8', dir: 'ltr' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', posixLocale: 'fr_FR.UTF-8', dir: 'ltr' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', posixLocale: 'de_DE.UTF-8', dir: 'ltr' },
  { code: 'zh', nativeName: '中文 (简体)', englishName: 'Chinese', posixLocale: 'zh_CN.UTF-8', dir: 'ltr' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', posixLocale: 'ja_JP.UTF-8', dir: 'ltr' },
  { code: 'pt', nativeName: 'Português', englishName: 'Portuguese', posixLocale: 'pt_BR.UTF-8', dir: 'ltr' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', posixLocale: 'ar_SA.UTF-8', dir: 'rtl' },
];

const LANG_STORAGE_KEY = 'eva-lang-v1';

export interface TranslationStrings {
  apps: {
    overview: string;
    overviewDesc: string;
    hardware: string;
    hardwareShort: string;
    hardwareDesc: string;
    evolution: string;
    evolutionDesc: string;
    browser: string;
    browserFull: string;
    browserDesc: string;
    compat: string;
    compatFull: string;
    compatDesc: string;
    optimizer: string;
    optimizerDesc: string;
    miner: string;
    minerDesc: string;
    console: string;
    consoleDesc: string;
    deploy: string;
  };
  common: {
    language: string;
    light: string;
    dark: string;
    lightMode: string;
    darkMode: string;
    online: string;
    metered: string;
    offline: string;
    internet: string;
    syncNow: string;
    syncing: string;
    back: string;
    next: string;
    close: string;
    skip: string;
    resume: string;
    finish: string;
  };
  quickSettings: {
    title: string;
    onlineHint: string;
    meteredHint: string;
    offlineHint: string;
    autoExpand: string;
    onReconnect: string;
    manualOnly: string;
    selfUpdate: string;
    enabled: string;
    paused: string;
    queuedTasks: string;
    waitingData: string;
    tour: string;
    firstBoot: string;
    update: string;
  };
  startMenu: {
    searchPlaceholder: string;
    pinnedApps: string;
    deployIso: string;
    detectedTargets: string;
  };
  overview: {
    heroSubtitleSuffix: string;
    openEva: string;
    manageDrivers: string;
    deployInstaller: string;
    takeTour: string;
    connOnline: string;
    connMetered: string;
    connOffline: string;
    manifestSynced: string;
    slotActive: string;
  };
  firstBoot: {
    badge: string;
    title: string;
    bodyPrefix: string;
    bodySuffix: string;
    driversHeading: string;
    allowWifi: string;
    allowWifiSub: string;
    allowMetered: string;
    allowMeteredSub: string;
    stayOffline: string;
    stayOfflineSub: string;
    wifiLabel: string;
    ethernetLabel: string;
    btLabel: string;
    dataLabel: string;
  };
  tour: {
    badge: string;
    titleDevices: string;
    titleOptions: string;
    titleDeploy: string;
    tabDevices: string;
    tabOptions: string;
    tabDeploy: string;
    prevDevice: string;
    nextDevice: string;
    activeOnSystem: string;
    switchToDevice: string;
    inspectDrivers: string;
    jumpToDevice: string;
    openLiveApp: string;
    skipTour: string;
    finishTour: string;
    pausedTitle: string;
    deployHeading: string;
    connectivityHeading: string;
    appearanceHeading: string;
  };
}

const EN: TranslationStrings = {
  apps: {
    overview: 'System',
    overviewDesc: 'Seed & adaptive overview',
    hardware: 'Device Manager',
    hardwareShort: 'This Device',
    hardwareDesc: 'Silicon & driver matrix',
    evolution: 'Eva',
    evolutionDesc: 'Adaptive AI evolution',
    browser: 'Browser',
    browserFull: 'Eva Secure Browser',
    browserDesc: 'Private sandboxed web',
    compat: 'Apps',
    compatFull: 'App Support',
    compatDesc: 'Linux, Windows, Android & Web',
    optimizer: 'Eva Update',
    optimizerDesc: 'OS, GPU, CPU & firmware',
    miner: 'Eva Miner',
    minerDesc: 'ESP32 & Bitaxe BTC fleet',
    console: 'Terminal',
    consoleDesc: 'Eva OS shell',
    deploy: 'Deploy',
  },
  common: {
    language: 'Language',
    light: 'Light',
    dark: 'Dark',
    lightMode: 'Light mode',
    darkMode: 'Dark mode',
    online: 'online',
    metered: 'metered',
    offline: 'offline',
    internet: 'Internet',
    syncNow: 'Sync now',
    syncing: 'Syncing',
    back: 'Back',
    next: 'Next',
    close: 'Close',
    skip: 'Skip',
    resume: 'Resume',
    finish: 'Finish',
  },
  quickSettings: {
    title: 'Network & data access',
    onlineHint: 'Full internet active. Eva OS pulls native drivers, delta updates, and AI evolution plans automatically.',
    meteredHint: 'Metered data policy active. Small critical updates sync immediately; large runtimes (>50 MB) pause for approval.',
    offlineHint: 'Air-gapped mode. OS runs from cached core modules and queues driver expansions until data access returns.',
    autoExpand: 'Auto-expand',
    onReconnect: 'On reconnect',
    manualOnly: 'Manual only',
    selfUpdate: 'Self-update',
    enabled: 'Enabled',
    paused: 'Paused',
    queuedTasks: 'Queued sync tasks',
    waitingData: 'Waiting for data access',
    tour: 'Tour',
    firstBoot: 'First-boot',
    update: 'Update',
  },
  startMenu: {
    searchPlaceholder: 'Search Eva OS apps, drivers, or commands',
    pinnedApps: 'Pinned apps',
    deployIso: 'Deploy ISO',
    detectedTargets: 'Detected hardware targets',
  },
  overview: {
    heroSubtitleSuffix: 'runs from an 18 MB All-in-One seed and adapts to its silicon.',
    openEva: 'Open Eva',
    manageDrivers: 'Manage drivers',
    deployInstaller: 'Deploy installer',
    takeTour: 'Take tour',
    connOnline: 'Internet connected — Eva live updates and expansion ready',
    connMetered: 'Metered data access — critical patches only, large runtimes queued',
    connOffline: 'Offline mode — running cached minimal core, changes queued',
    manifestSynced: 'System manifest is synchronized with the active target profile.',
    slotActive: 'active',
  },
  firstBoot: {
    badge: 'First boot · 18 MB All-in-One Eva seed',
    title: 'Allow Ethernet, Wi-Fi, or data so Eva seed can grow',
    bodyPrefix: 'Eva OS booted on',
    bodySuffix: 'with generic Ethernet, Wi-Fi, Bluetooth, and data drivers ready. Choose how Eva should connect to fetch matched drivers, firmware, and updates for your hardware.',
    driversHeading: 'Generic connectivity drivers built into the seed',
    allowWifi: 'Allow Ethernet / Wi-Fi',
    allowWifiSub: 'Full seed growth & driver upgrades',
    allowMetered: 'Allow Data (Metered)',
    allowMeteredSub: 'Small patches only, pause large files',
    stayOffline: 'Stay offline for now',
    stayOfflineSub: 'Keep generic drivers & queue growth',
    wifiLabel: 'Generic Wi-Fi',
    ethernetLabel: 'Generic Ethernet',
    btLabel: 'Generic Bluetooth',
    dataLabel: 'Generic Data / Cellular',
  },
  tour: {
    badge: 'Eva OS Interactive First-Boot Tour',
    titleDevices: 'Supported devices — preview any target live',
    titleOptions: 'Functional apps & system options',
    titleDeploy: 'Deployment modes, connectivity & appearance',
    tabDevices: '1. Devices',
    tabOptions: '2. Apps & options',
    tabDeploy: '3. Deployment & controls',
    prevDevice: 'Prev device',
    nextDevice: 'Next device',
    activeOnSystem: 'Active on system',
    switchToDevice: 'Switch live system to this device',
    inspectDrivers: 'Inspect drivers live',
    jumpToDevice: 'Jump directly to any device',
    openLiveApp: 'Open live app',
    skipTour: 'Skip tour',
    finishTour: 'Finish tour',
    pausedTitle: 'First-boot tour paused',
    deployHeading: 'Deployment modes (click any edition to open its live builder)',
    connectivityHeading: 'Live connectivity policy',
    appearanceHeading: 'Appearance',
  },
};

const DICTIONARIES: Record<LanguageCode, TranslationStrings> = {
  en: EN,
  es: {
    apps: {
      overview: 'Sistema',
      overviewDesc: 'Resumen de semilla y adaptación',
      hardware: 'Administrador de dispositivos',
      hardwareShort: 'Este equipo',
      hardwareDesc: 'Matriz de silicio y controladores',
      evolution: 'Eva',
      evolutionDesc: 'Evolución IA adaptativa',
      browser: 'Navegador',
      browserFull: 'Navegador seguro Eva',
      browserDesc: 'Web privada en entorno aislado',
      compat: 'Aplicaciones',
      compatFull: 'Compatibilidad de apps',
      compatDesc: 'Linux, Windows, Android y Web',
      optimizer: 'Eva Update',
      optimizerDesc: 'SO, GPU, CPU y firmware',
      miner: 'Eva Miner',
      minerDesc: 'Flota BTC ESP32 y Bitaxe',
      console: 'Terminal',
      consoleDesc: 'Consola de Eva OS',
      deploy: 'Desplegar',
    },
    common: {
      language: 'Idioma',
      light: 'Claro',
      dark: 'Oscuro',
      lightMode: 'Modo claro',
      darkMode: 'Modo oscuro',
      online: 'en línea',
      metered: 'medido',
      offline: 'sin conexión',
      internet: 'Internet',
      syncNow: 'Sincronizar',
      syncing: 'Sincronizando',
      back: 'Atrás',
      next: 'Siguiente',
      close: 'Cerrar',
      skip: 'Omitir',
      resume: 'Reanudar',
      finish: 'Finalizar',
    },
    quickSettings: {
      title: 'Red y acceso a datos',
      onlineHint: 'Internet completo activo. Eva OS descarga controladores, actualizaciones y planes IA automáticamente.',
      meteredHint: 'Modo de datos medidos. Solo parches críticos; descargas grandes (>50 MB) esperan aprobación.',
      offlineHint: 'Modo sin conexión. Funciona desde el núcleo en caché y encola expansiones hasta volver en línea.',
      autoExpand: 'Auto-expandir',
      onReconnect: 'Al reconectar',
      manualOnly: 'Solo manual',
      selfUpdate: 'Auto-actualizar',
      enabled: 'Activo',
      paused: 'Pausado',
      queuedTasks: 'Tareas en cola',
      waitingData: 'Esperando acceso a datos',
      tour: 'Recorrido',
      firstBoot: 'Inicio',
      update: 'Actualizar',
    },
    startMenu: {
      searchPlaceholder: 'Buscar apps, controladores o comandos de Eva OS',
      pinnedApps: 'Aplicaciones fijadas',
      deployIso: 'Desplegar ISO',
      detectedTargets: 'Dispositivos detectados',
    },
    overview: {
      heroSubtitleSuffix: 'arranca desde una semilla Todo-en-Uno de 18 MB y se adapta a su hardware.',
      openEva: 'Abrir Eva',
      manageDrivers: 'Gestionar drivers',
      deployInstaller: 'Desplegar instalador',
      takeTour: 'Iniciar recorrido',
      connOnline: 'Internet conectado — actualizaciones en vivo y expansión listas',
      connMetered: 'Datos medidos — solo parches críticos, archivos grandes en cola',
      connOffline: 'Modo sin conexión — núcleo mínimo activo, cambios en cola',
      manifestSynced: 'El manifiesto del sistema está sincronizado con el perfil activo.',
      slotActive: 'activa',
    },
    firstBoot: {
      badge: 'Primer inicio · Semilla Todo-en-Uno de 18 MB',
      title: 'Permite Ethernet, Wi-Fi o datos para que Eva crezca',
      bodyPrefix: 'Eva OS arrancó en',
      bodySuffix: 'con controladores genéricos de Ethernet, Wi-Fi, Bluetooth y datos listos. Elige cómo conectar para descargar controladores, firmware y actualizaciones.',
      driversHeading: 'Controladores genéricos integrados en la semilla',
      allowWifi: 'Permitir Ethernet / Wi-Fi',
      allowWifiSub: 'Crecimiento completo y controladores',
      allowMetered: 'Permitir datos (medidos)',
      allowMeteredSub: 'Solo parches pequeños, pausa archivos grandes',
      stayOffline: 'Seguir sin conexión',
      stayOfflineSub: 'Mantener drivers genéricos y encolar',
      wifiLabel: 'Wi-Fi genérico',
      ethernetLabel: 'Ethernet genérico',
      btLabel: 'Bluetooth genérico',
      dataLabel: 'Datos / Celular genérico',
    },
    tour: {
      badge: 'Recorrido interactivo de primer inicio de Eva OS',
      titleDevices: 'Dispositivos compatibles — pruébalos en vivo',
      titleOptions: 'Aplicaciones y opciones funcionales',
      titleDeploy: 'Modos de despliegue, conectividad y apariencia',
      tabDevices: '1. Dispositivos',
      tabOptions: '2. Apps y opciones',
      tabDeploy: '3. Despliegue y controles',
      prevDevice: 'Anterior',
      nextDevice: 'Siguiente',
      activeOnSystem: 'Activo en el sistema',
      switchToDevice: 'Cambiar sistema a este dispositivo',
      inspectDrivers: 'Ver controladores',
      jumpToDevice: 'Ir directamente a un dispositivo',
      openLiveApp: 'Abrir app',
      skipTour: 'Omitir',
      finishTour: 'Finalizar',
      pausedTitle: 'Recorrido en pausa',
      deployHeading: 'Modos de despliegue (abre el creador de cada edición)',
      connectivityHeading: 'Política de conectividad en vivo',
      appearanceHeading: 'Apariencia',
    },
  },
  fr: {
    apps: {
      overview: 'Système',
      overviewDesc: 'Aperçu graine et adaptation',
      hardware: 'Gestionnaire de périphériques',
      hardwareShort: 'Cet appareil',
      hardwareDesc: 'Matériel et pilotes',
      evolution: 'Eva',
      evolutionDesc: 'Évolution IA adaptative',
      browser: 'Navigateur',
      browserFull: 'Navigateur sécurisé Eva',
      browserDesc: 'Web privé isolé',
      compat: 'Applications',
      compatFull: 'Support applicatif',
      compatDesc: 'Linux, Windows, Android et Web',
      optimizer: 'Eva Update',
      optimizerDesc: 'OS, GPU, CPU et firmware',
      miner: 'Eva Miner',
      minerDesc: 'Flotte BTC ESP32 et Bitaxe',
      console: 'Terminal',
      consoleDesc: 'Shell Eva OS',
      deploy: 'Déployer',
    },
    common: {
      language: 'Langue',
      light: 'Clair',
      dark: 'Sombre',
      lightMode: 'Mode clair',
      darkMode: 'Mode sombre',
      online: 'en ligne',
      metered: 'limité',
      offline: 'hors ligne',
      internet: 'Internet',
      syncNow: 'Synchroniser',
      syncing: 'Synchronisation',
      back: 'Retour',
      next: 'Suivant',
      close: 'Fermer',
      skip: 'Passer',
      resume: 'Reprendre',
      finish: 'Terminer',
    },
    quickSettings: {
      title: 'Réseau et accès aux données',
      onlineHint: 'Internet complet actif. Eva OS récupère pilotes, mises à jour et plans IA automatiquement.',
      meteredHint: 'Données limitées actives. Petits correctifs immédiats ; gros fichiers (>50 Mo) en attente.',
      offlineHint: 'Mode hors ligne. Le système tourne sur le noyau en cache et met les ajouts en file.',
      autoExpand: 'Auto-étendre',
      onReconnect: 'À la reconnexion',
      manualOnly: 'Manuel',
      selfUpdate: 'Auto-mise à jour',
      enabled: 'Activé',
      paused: 'En pause',
      queuedTasks: 'Tâches en attente',
      waitingData: 'En attente de réseau',
      tour: 'Visite',
      firstBoot: '1er démarrage',
      update: 'MàJ',
    },
    startMenu: {
      searchPlaceholder: 'Rechercher apps, pilotes ou commandes Eva OS',
      pinnedApps: 'Applications épinglées',
      deployIso: 'Déployer ISO',
      detectedTargets: 'Appareils détectés',
    },
    overview: {
      heroSubtitleSuffix: 'démarre depuis une graine Tout-en-Un de 18 Mo et s’adapte au matériel.',
      openEva: 'Ouvrir Eva',
      manageDrivers: 'Gérer les pilotes',
      deployInstaller: 'Déployer l’installateur',
      takeTour: 'Faire la visite',
      connOnline: 'Internet connecté — mises à jour en direct prêtes',
      connMetered: 'Données limitées — correctifs critiques uniquement',
      connOffline: 'Hors ligne — noyau minimal actif, ajouts en attente',
      manifestSynced: 'Le manifeste système est synchronisé avec le profil actif.',
      slotActive: 'active',
    },
    firstBoot: {
      badge: 'Premier démarrage · Graine Tout-en-Un de 18 Mo',
      title: 'Autorisez Ethernet, Wi-Fi ou les données pour Eva',
      bodyPrefix: 'Eva OS a démarré sur',
      bodySuffix: 'avec les pilotes génériques Ethernet, Wi-Fi, Bluetooth et données prêts. Choisissez comment connecter Eva pour récupérer pilotes et mises à jour.',
      driversHeading: 'Pilotes génériques inclus dans la graine',
      allowWifi: 'Autoriser Ethernet / Wi-Fi',
      allowWifiSub: 'Croissance complète et pilotes',
      allowMetered: 'Autoriser données (limitées)',
      allowMeteredSub: 'Petits correctifs uniquement',
      stayOffline: 'Rester hors ligne',
      stayOfflineSub: 'Garder pilotes génériques et en file',
      wifiLabel: 'Wi-Fi générique',
      ethernetLabel: 'Ethernet générique',
      btLabel: 'Bluetooth générique',
      dataLabel: 'Données / Cellulaire générique',
    },
    tour: {
      badge: 'Visite guidée interactive Eva OS',
      titleDevices: 'Appareils pris en charge — aperçu en direct',
      titleOptions: 'Applications et options fonctionnelles',
      titleDeploy: 'Modes de déploiement, réseau et apparence',
      tabDevices: '1. Appareils',
      tabOptions: '2. Apps & options',
      tabDeploy: '3. Déploiement',
      prevDevice: 'Précédent',
      nextDevice: 'Suivant',
      activeOnSystem: 'Actif',
      switchToDevice: 'Activer cet appareil',
      inspectDrivers: 'Voir les pilotes',
      jumpToDevice: 'Aller à un appareil',
      openLiveApp: 'Ouvrir l’app',
      skipTour: 'Passer',
      finishTour: 'Terminer',
      pausedTitle: 'Visite en pause',
      deployHeading: 'Modes de déploiement',
      connectivityHeading: 'Politique réseau',
      appearanceHeading: 'Apparence',
    },
  },
  de: {
    apps: {
      overview: 'System',
      overviewDesc: 'Seed- und Adaptionsübersicht',
      hardware: 'Geräte-Manager',
      hardwareShort: 'Dieses Gerät',
      hardwareDesc: 'Hardware & Treibermatrix',
      evolution: 'Eva',
      evolutionDesc: 'Adaptive KI-Optimierung',
      browser: 'Browser',
      browserFull: 'Eva Secure Browser',
      browserDesc: 'Privates Sandbox-Web',
      compat: 'Apps',
      compatFull: 'App-Unterstützung',
      compatDesc: 'Linux, Windows, Android & Web',
      optimizer: 'Eva Update',
      optimizerDesc: 'OS, GPU, CPU & Firmware',
      miner: 'Eva Miner',
      minerDesc: 'ESP32 & Bitaxe BTC-Flotte',
      console: 'Terminal',
      consoleDesc: 'Eva OS Shell',
      deploy: 'Bereitstellen',
    },
    common: {
      language: 'Sprache',
      light: 'Hell',
      dark: 'Dunkel',
      lightMode: 'Heller Modus',
      darkMode: 'Dunkler Modus',
      online: 'online',
      metered: 'getaktet',
      offline: 'offline',
      internet: 'Internet',
      syncNow: 'Jetzt synchronisieren',
      syncing: 'Synchronisiert',
      back: 'Zurück',
      next: 'Weiter',
      close: 'Schließen',
      skip: 'Überspringen',
      resume: 'Fortsetzen',
      finish: 'Fertig',
    },
    quickSettings: {
      title: 'Netzwerk & Datenzugriff',
      onlineHint: 'Volles Internet aktiv. Eva OS lädt Treiber, Updates und KI-Pläne automatisch.',
      meteredHint: 'Getaktete Verbindung aktiv. Kritische Patches sofort; große Dateien (>50 MB) pausiert.',
      offlineHint: 'Offline-Modus. Läuft vom zwischengespeicherten Kern und reiht Updates ein.',
      autoExpand: 'Auto-Erweiterung',
      onReconnect: 'Bei Verbindung',
      manualOnly: 'Nur manuell',
      selfUpdate: 'Auto-Update',
      enabled: 'Aktiv',
      paused: 'Pausiert',
      queuedTasks: 'Ausstehende Aufgaben',
      waitingData: 'Warte auf Datenzugriff',
      tour: 'Tour',
      firstBoot: 'Erststart',
      update: 'Update',
    },
    startMenu: {
      searchPlaceholder: 'Eva OS Apps, Treiber oder Befehle suchen',
      pinnedApps: 'Angeheftete Apps',
      deployIso: 'ISO bereitstellen',
      detectedTargets: 'Erkannte Zielgeräte',
    },
    overview: {
      heroSubtitleSuffix: 'startet aus einem 18-MB-All-in-One-Seed und passt sich seiner Hardware an.',
      openEva: 'Eva öffnen',
      manageDrivers: 'Treiber verwalten',
      deployInstaller: 'Installer bereitstellen',
      takeTour: 'Tour starten',
      connOnline: 'Internet verbunden — Live-Updates und Wachstum bereit',
      connMetered: 'Getaktete Daten — nur kritische Patches, große Pakete in Warteschlange',
      connOffline: 'Offline-Modus — minimaler Kern aktiv, Änderungen vorgemerkt',
      manifestSynced: 'Systemmanifest ist mit dem aktiven Profil synchronisiert.',
      slotActive: 'aktiv',
    },
    firstBoot: {
      badge: 'Erststart · 18 MB All-in-One Eva Seed',
      title: 'Ethernet, WLAN oder Daten erlauben, damit Eva wachsen kann',
      bodyPrefix: 'Eva OS ist auf',
      bodySuffix: 'mit generischen Ethernet-, WLAN-, Bluetooth- und Datentreibern gestartet. Wähle, wie Eva passende Treiber und Updates abrufen soll.',
      driversHeading: 'Integrierte generische Verbindungstreiber',
      allowWifi: 'Ethernet / WLAN erlauben',
      allowWifiSub: 'Volles Wachstum & Treiber-Upgrades',
      allowMetered: 'Daten erlauben (getaktet)',
      allowMeteredSub: 'Nur kleine Patches, große pausieren',
      stayOffline: 'Vorerst offline bleiben',
      stayOfflineSub: 'Generische Treiber behalten',
      wifiLabel: 'Generisches WLAN',
      ethernetLabel: 'Generisches Ethernet',
      btLabel: 'Generisches Bluetooth',
      dataLabel: 'Generische Daten / Mobilfunk',
    },
    tour: {
      badge: 'Interaktive Eva OS Erststart-Tour',
      titleDevices: 'Unterstützte Geräte — live testen',
      titleOptions: 'Funktionale Apps & Systemoptionen',
      titleDeploy: 'Bereitstellungsmodi, Netzwerk & Design',
      tabDevices: '1. Geräte',
      tabOptions: '2. Apps & Optionen',
      tabDeploy: '3. Bereitstellung',
      prevDevice: 'Zurück',
      nextDevice: 'Weiter',
      activeOnSystem: 'Aktiv',
      switchToDevice: 'System auf dieses Gerät umschalten',
      inspectDrivers: 'Treiber ansehen',
      jumpToDevice: 'Direkt zu einem Gerät springen',
      openLiveApp: 'App öffnen',
      skipTour: 'Überspringen',
      finishTour: 'Tour beenden',
      pausedTitle: 'Tour pausiert',
      deployHeading: 'Bereitstellungsmodi',
      connectivityHeading: 'Netzwerkrichtlinie',
      appearanceHeading: 'Erscheinungsbild',
    },
  },
  zh: {
    apps: {
      overview: '系统',
      overviewDesc: '种子与自适应概览',
      hardware: '设备管理器',
      hardwareShort: '此设备',
      hardwareDesc: '硬件与驱动矩阵',
      evolution: 'Eva',
      evolutionDesc: '自适应 AI 优化',
      browser: '浏览器',
      browserFull: 'Eva 安全浏览器',
      browserDesc: '隐私沙箱网页浏览',
      compat: '应用',
      compatFull: '应用兼容',
      compatDesc: 'Linux、Windows、Android 与 Web',
      optimizer: 'Eva 更新',
      optimizerDesc: '系统、GPU、CPU 与固件',
      miner: 'Eva 矿机',
      minerDesc: 'ESP32 与 Bitaxe BTC 集群',
      console: '终端',
      consoleDesc: 'Eva OS 命令行',
      deploy: '部署',
    },
    common: {
      language: '语言',
      light: '浅色',
      dark: '深色',
      lightMode: '浅色模式',
      darkMode: '深色模式',
      online: '在线',
      metered: '按流量',
      offline: '离线',
      internet: '网络',
      syncNow: '立即同步',
      syncing: '同步中',
      back: '上一步',
      next: '下一步',
      close: '关闭',
      skip: '跳过',
      resume: '继续',
      finish: '完成',
    },
    quickSettings: {
      title: '网络与数据访问',
      onlineHint: '已连接完整网络。Eva OS 会自动拉取原生驱动、增量更新和 AI 优化方案。',
      meteredHint: '按流量计费策略已启用。仅同步小型关键补丁，大文件 (>50 MB) 将暂停等待确认。',
      offlineHint: '离线模式。系统使用缓存核心运行，待恢复联网后自动同步。',
      autoExpand: '自动扩展',
      onReconnect: '重连时',
      manualOnly: '仅手动',
      selfUpdate: '自动更新',
      enabled: '已启用',
      paused: '已暂停',
      queuedTasks: '待同步任务',
      waitingData: '等待数据连接',
      tour: '导览',
      firstBoot: '首次启动',
      update: '更新',
    },
    startMenu: {
      searchPlaceholder: '搜索 Eva OS 应用、驱动或命令',
      pinnedApps: '已固定应用',
      deployIso: '部署 ISO',
      detectedTargets: '已检测硬件目标',
    },
    overview: {
      heroSubtitleSuffix: '从 18 MB 一体化种子启动并自动适配硬件。',
      openEva: '打开 Eva',
      manageDrivers: '管理驱动',
      deployInstaller: '部署安装器',
      takeTour: '开始导览',
      connOnline: '已连接互联网 — 实时更新与扩展已就绪',
      connMetered: '按流量数据 — 仅关键补丁，大文件已排队',
      connOffline: '离线模式 — 运行缓存核心，更改已排队',
      manifestSynced: '系统清单已与当前目标配置同步。',
      slotActive: '当前活动',
    },
    firstBoot: {
      badge: '首次启动 · 18 MB 一体化 Eva 种子',
      title: '允许以太网、Wi-Fi 或数据访问以让 Eva 种子成长',
      bodyPrefix: 'Eva OS 已在',
      bodySuffix: '启动，并已内置通用以太网、Wi-Fi、蓝牙和数据驱动。请选择联网方式以获取匹配的驱动、固件与更新。',
      driversHeading: '种子内置通用连接驱动',
      allowWifi: '允许以太网 / Wi-Fi',
      allowWifiSub: '完整成长与驱动升级',
      allowMetered: '允许数据（按流量）',
      allowMeteredSub: '仅小补丁，暂停大文件',
      stayOffline: '暂时离线',
      stayOfflineSub: '保留通用驱动并排队扩展',
      wifiLabel: '通用 Wi-Fi',
      ethernetLabel: '通用以太网',
      btLabel: '通用蓝牙',
      dataLabel: '通用数据 / 蜂窝',
    },
    tour: {
      badge: 'Eva OS 首次启动交互导览',
      titleDevices: '支持的设备 — 实时切换预览',
      titleOptions: '功能应用与系统选项',
      titleDeploy: '部署模式、网络与外观',
      tabDevices: '1. 设备',
      tabOptions: '2. 应用与选项',
      tabDeploy: '3. 部署与设置',
      prevDevice: '上一个设备',
      nextDevice: '下一个设备',
      activeOnSystem: '当前使用中',
      switchToDevice: '切换系统到此设备',
      inspectDrivers: '查看驱动',
      jumpToDevice: '直接跳转到任意设备',
      openLiveApp: '打开应用',
      skipTour: '跳过导览',
      finishTour: '完成导览',
      pausedTitle: '导览已暂停',
      deployHeading: '部署模式',
      connectivityHeading: '实时联网策略',
      appearanceHeading: '外观',
    },
  },
  ja: {
    apps: {
      overview: 'システム',
      overviewDesc: 'シードと適応概要',
      hardware: 'デバイスマネージャー',
      hardwareShort: 'このデバイス',
      hardwareDesc: 'ハードウェアとドライバ',
      evolution: 'Eva',
      evolutionDesc: '適応型 AI 最適化',
      browser: 'ブラウザ',
      browserFull: 'Eva セキュアブラウザ',
      browserDesc: '安全なサンドボックスWeb',
      compat: 'アプリ',
      compatFull: 'アプリ互換',
      compatDesc: 'Linux, Windows, Android, Web',
      optimizer: 'Eva アップデート',
      optimizerDesc: 'OS, GPU, CPU, ファームウェア',
      miner: 'Eva マイナー',
      minerDesc: 'ESP32 / Bitaxe BTC',
      console: 'ターミナル',
      consoleDesc: 'Eva OS シェル',
      deploy: 'デプロイ',
    },
    common: {
      language: '言語',
      light: 'ライト',
      dark: 'ダーク',
      lightMode: 'ライトモード',
      darkMode: 'ダークモード',
      online: 'オンライン',
      metered: '従量制',
      offline: 'オフライン',
      internet: 'ネット',
      syncNow: '今すぐ同期',
      syncing: '同期中',
      back: '戻る',
      next: '次へ',
      close: '閉じる',
      skip: 'スキップ',
      resume: '再開',
      finish: '完了',
    },
    quickSettings: {
      title: 'ネットワークとデータ',
      onlineHint: 'インターネット接続中。ドライバ、更新、AI最適化を自動で取得します。',
      meteredHint: '従量課金モード。重要なパッチのみ即時同期し、大容量ファイルは保留します。',
      offlineHint: 'オフラインモード。キャッシュ済みコアで動作し、拡張を待機させます。',
      autoExpand: '自動拡張',
      onReconnect: '再接続時',
      manualOnly: '手動のみ',
      selfUpdate: '自動更新',
      enabled: '有効',
      paused: '一時停止',
      queuedTasks: '待機中タスク',
      waitingData: '通信待機中',
      tour: 'ツアー',
      firstBoot: '初回設定',
      update: '更新',
    },
    startMenu: {
      searchPlaceholder: 'アプリ・ドライバ・コマンドを検索',
      pinnedApps: 'ピン留めアプリ',
      deployIso: 'ISO を展開',
      detectedTargets: '検出済みデバイス',
    },
    overview: {
      heroSubtitleSuffix: 'は 18 MB のオールインワンシードで起動し、ハードウェアに適応します。',
      openEva: 'Eva を開く',
      manageDrivers: 'ドライバ管理',
      deployInstaller: 'インストーラ作成',
      takeTour: 'ツアーを開始',
      connOnline: 'オンライン — 自動更新と拡張の準備完了',
      connMetered: '従量制データ — 重要パッチのみ適用、大容量は保留',
      connOffline: 'オフライン — 最小コアで動作、変更を待機中',
      manifestSynced: 'システムマニフェストはアクティブプロファイルと同期済みです。',
      slotActive: '稼働中',
    },
    firstBoot: {
      badge: '初回起動 · 18 MB オールインワン Eva シード',
      title: 'Eva シードが成長できるよう有線 LAN・Wi-Fi・データを許可',
      bodyPrefix: 'Eva OS は',
      bodySuffix: '上で汎用イーサネット・Wi-Fi・Bluetooth・データドライバを読み込み起動しました。更新とドライバ取得のための接続方法を選択してください。',
      driversHeading: 'シード内蔵の汎用接続ドライバ',
      allowWifi: '有線 LAN / Wi-Fi を許可',
      allowWifiSub: '完全な成長とドライバ更新',
      allowMetered: 'データを許可（従量制）',
      allowMeteredSub: '小パッチのみ、大容量は保留',
      stayOffline: '今はオフライン',
      stayOfflineSub: '汎用ドライバを維持して待機',
      wifiLabel: '汎用 Wi-Fi',
      ethernetLabel: '汎用イーサネット',
      btLabel: '汎用 Bluetooth',
      dataLabel: '汎用データ / セルラー',
    },
    tour: {
      badge: 'Eva OS 初回インタラクティブツアー',
      titleDevices: '対応デバイス — ライブ切替プレビュー',
      titleOptions: '機能アプリとシステム設定',
      titleDeploy: 'デプロイモード・通信・外観',
      tabDevices: '1. デバイス',
      tabOptions: '2. アプリと機能',
      tabDeploy: '3. デプロイ',
      prevDevice: '前へ',
      nextDevice: '次へ',
      activeOnSystem: '現在選択中',
      switchToDevice: 'このデバイスに切替',
      inspectDrivers: 'ドライバ確認',
      jumpToDevice: 'デバイスを直接選択',
      openLiveApp: 'アプリを開く',
      skipTour: 'スキップ',
      finishTour: 'ツアー完了',
      pausedTitle: 'ツアー一時停止中',
      deployHeading: 'デプロイモード',
      connectivityHeading: '接続ポリシー',
      appearanceHeading: '外観',
    },
  },
  pt: {
    apps: {
      overview: 'Sistema',
      overviewDesc: 'Visão geral e adaptação',
      hardware: 'Gerenciador de dispositivos',
      hardwareShort: 'Este dispositivo',
      hardwareDesc: 'Silício e matriz de drivers',
      evolution: 'Eva',
      evolutionDesc: 'Evolução IA adaptativa',
      browser: 'Navegador',
      browserFull: 'Navegador seguro Eva',
      browserDesc: 'Web privada em sandbox',
      compat: 'Apps',
      compatFull: 'Suporte a apps',
      compatDesc: 'Linux, Windows, Android e Web',
      optimizer: 'Eva Update',
      optimizerDesc: 'SO, GPU, CPU e firmware',
      miner: 'Eva Miner',
      minerDesc: 'Frota BTC ESP32 e Bitaxe',
      console: 'Terminal',
      consoleDesc: 'Shell do Eva OS',
      deploy: 'Implantar',
    },
    common: {
      language: 'Idioma',
      light: 'Claro',
      dark: 'Escuro',
      lightMode: 'Modo claro',
      darkMode: 'Modo escuro',
      online: 'online',
      metered: 'limitado',
      offline: 'offline',
      internet: 'Internet',
      syncNow: 'Sincronizar',
      syncing: 'Sincronizando',
      back: 'Voltar',
      next: 'Avançar',
      close: 'Fechar',
      skip: 'Pular',
      resume: 'Retomar',
      finish: 'Concluir',
    },
    quickSettings: {
      title: 'Rede e acesso a dados',
      onlineHint: 'Internet completa ativa. O Eva OS baixa drivers, atualizações e planos de IA automaticamente.',
      meteredHint: 'Modo de dados limitados. Apenas correções críticas; arquivos grandes (>50 MB) ficam em espera.',
      offlineHint: 'Modo offline. Executa a partir do núcleo em cache e enfileira expansões.',
      autoExpand: 'Auto-expandir',
      onReconnect: 'Ao reconectar',
      manualOnly: 'Manual',
      selfUpdate: 'Auto-atualizar',
      enabled: 'Ativado',
      paused: 'Pausado',
      queuedTasks: 'Tarefas na fila',
      waitingData: 'Aguardando dados',
      tour: 'Tour',
      firstBoot: 'Início',
      update: 'Atualizar',
    },
    startMenu: {
      searchPlaceholder: 'Buscar apps, drivers ou comandos do Eva OS',
      pinnedApps: 'Apps fixados',
      deployIso: 'Implantar ISO',
      detectedTargets: 'Dispositivos detectados',
    },
    overview: {
      heroSubtitleSuffix: 'inicia de uma semente Tudo-em-Um de 18 MB e se adapta ao hardware.',
      openEva: 'Abrir Eva',
      manageDrivers: 'Gerenciar drivers',
      deployInstaller: 'Implantar instalador',
      takeTour: 'Fazer tour',
      connOnline: 'Internet conectada — atualizações e expansão prontas',
      connMetered: 'Dados limitados — apenas correções críticas na fila',
      connOffline: 'Offline — núcleo mínimo ativo, alterações na fila',
      manifestSynced: 'O manifesto do sistema está sincronizado com o perfil ativo.',
      slotActive: 'ativo',
    },
    firstBoot: {
      badge: 'Primeira inicialização · Semente Tudo-em-Um de 18 MB',
      title: 'Permita Ethernet, Wi-Fi ou dados para a Eva crescer',
      bodyPrefix: 'O Eva OS iniciou em',
      bodySuffix: 'com drivers genéricos de Ethernet, Wi-Fi, Bluetooth e dados prontos. Escolha como conectar para baixar drivers e atualizações.',
      driversHeading: 'Drivers genéricos incluídos na semente',
      allowWifi: 'Permitir Ethernet / Wi-Fi',
      allowWifiSub: 'Crescimento completo e drivers',
      allowMetered: 'Permitir dados (limitados)',
      allowMeteredSub: 'Apenas correções pequenas',
      stayOffline: 'Ficar offline por agora',
      stayOfflineSub: 'Manter drivers genéricos na fila',
      wifiLabel: 'Wi-Fi genérico',
      ethernetLabel: 'Ethernet genérico',
      btLabel: 'Bluetooth genérico',
      dataLabel: 'Dados / Celular genérico',
    },
    tour: {
      badge: 'Tour interativo inicial do Eva OS',
      titleDevices: 'Dispositivos compatíveis — teste ao vivo',
      titleOptions: 'Apps funcionais e opções do sistema',
      titleDeploy: 'Modos de implantação, rede e aparência',
      tabDevices: '1. Dispositivos',
      tabOptions: '2. Apps e opções',
      tabDeploy: '3. Implantação',
      prevDevice: 'Anterior',
      nextDevice: 'Próximo',
      activeOnSystem: 'Ativo no sistema',
      switchToDevice: 'Mudar sistema para este dispositivo',
      inspectDrivers: 'Ver drivers',
      jumpToDevice: 'Ir para qualquer dispositivo',
      openLiveApp: 'Abrir app',
      skipTour: 'Pular',
      finishTour: 'Concluir',
      pausedTitle: 'Tour pausado',
      deployHeading: 'Modos de implantação',
      connectivityHeading: 'Política de conectividade',
      appearanceHeading: 'Aparência',
    },
  },
  ar: {
    apps: {
      overview: 'النظام',
      overviewDesc: 'نظرة عامة على النواة والتكيف',
      hardware: 'إدارة الأجهزة',
      hardwareShort: 'هذا الجهاز',
      hardwareDesc: 'مصفوفة العتاد والتعريفات',
      evolution: 'إيفا',
      evolutionDesc: 'تطوير ذكي متكيف',
      browser: 'المتصفح',
      browserFull: 'متصفح إيفا الآمن',
      browserDesc: 'تصفح معزول وآمن',
      compat: 'التطبيقات',
      compatFull: 'دعم التطبيقات',
      compatDesc: 'لينكس، ويندوز، أندرويد وويب',
      optimizer: 'تحديث إيفا',
      optimizerDesc: 'النظام والمعالج والرسوميات',
      miner: 'معدن إيفا',
      minerDesc: 'أجهزة ESP32 و Bitaxe',
      console: 'الطرفية',
      consoleDesc: 'سطر أوامر Eva OS',
      deploy: 'نشر',
    },
    common: {
      language: 'اللغة',
      light: 'فاتح',
      dark: 'داكن',
      lightMode: 'الوضع الفاتح',
      darkMode: 'الوضع الداكن',
      online: 'متصل',
      metered: 'محدود',
      offline: 'غير متصل',
      internet: 'إنترنت',
      syncNow: 'مزامنة الآن',
      syncing: 'جارٍ المزامنة',
      back: 'رجوع',
      next: 'التالي',
      close: 'إغلاق',
      skip: 'تخطي',
      resume: 'استئناف',
      finish: 'إنهاء',
    },
    quickSettings: {
      title: 'الشبكة والبيانات',
      onlineHint: 'الإنترنت الكامل نشط. تقوم Eva OS بتنزيل التعريفات والتحديثات تلقائيًا.',
      meteredHint: 'وضع البيانات المحدودة نشط. يتم تطبيق التحديثات الحرجة فقط.',
      offlineHint: 'وضع عدم الاتصال. يعمل النظام من النواة المخزنة مؤقتًا.',
      autoExpand: 'توسع تلقائي',
      onReconnect: 'عند الاتصال',
      manualOnly: 'يدوي فقط',
      selfUpdate: 'تحديث ذاتي',
      enabled: 'مفعل',
      paused: 'متوقف',
      queuedTasks: 'المهام المعلقة',
      waitingData: 'بانتظار الاتصال',
      tour: 'جولة',
      firstBoot: 'الإعداد الأول',
      update: 'تحديث',
    },
    startMenu: {
      searchPlaceholder: 'ابحث في تطبيقات أو تعريفات Eva OS',
      pinnedApps: 'التطبيقات المثبتة',
      deployIso: 'نشر ISO',
      detectedTargets: 'الأجهزة المكتشفة',
    },
    overview: {
      heroSubtitleSuffix: 'يعمل من نواة شاملة بحجم 18 ميجابايت ويتكيف مع العتاد.',
      openEva: 'افتح إيفا',
      manageDrivers: 'إدارة التعريفات',
      deployInstaller: 'نشر المثبت',
      takeTour: 'ابدأ الجولة',
      connOnline: 'الإنترنت متصل — التحديثات والتوسع جاهزان',
      connMetered: 'بيانات محدودة — التحديثات الحرجة فقط',
      connOffline: 'غير متصل — النواة الأساسية نشطة',
      manifestSynced: 'بيان النظام متزامن مع الجهاز النشط.',
      slotActive: 'نشط',
    },
    firstBoot: {
      badge: 'أول تشغيل · نواة Eva بحجم 18 ميجابايت',
      title: 'اسمح بالإيثرنت أو الواي فاي أو البيانات لتنمو Eva',
      bodyPrefix: 'بدأ Eva OS على',
      bodySuffix: 'مع تعريفات عامة للإيثرنت والواي فاي والبلوتوث والبيانات جاهزة. اختر طريقة الاتصال لتنزيل التعريفات والتحديثات.',
      driversHeading: 'تعريفات الاتصال العامة المدمجة',
      allowWifi: 'السماح بالإيثرنت / الواي فاي',
      allowWifiSub: 'نمو كامل وتحديث التعريفات',
      allowMetered: 'السماح بالبيانات (محدودة)',
      allowMeteredSub: 'تصحيحات صغيرة فقط',
      stayOffline: 'البقاء بدون اتصال',
      stayOfflineSub: 'الاحتفاظ بالتعريفات العامة',
      wifiLabel: 'واي فاي عام',
      ethernetLabel: 'إيثرنت عام',
      btLabel: 'بلوتوث عام',
      dataLabel: 'بيانات / خلوي عام',
    },
    tour: {
      badge: 'جولة تفاعلية لأول تشغيل في Eva OS',
      titleDevices: 'الأجهزة المدعومة — معاينة مباشرة',
      titleOptions: 'التطبيقات والخيارات الوظيفية',
      titleDeploy: 'أوضاع النشر والشبكة والمظهر',
      tabDevices: '1. الأجهزة',
      tabOptions: '2. التطبيقات والخيارات',
      tabDeploy: '3. النشر والإعدادات',
      prevDevice: 'السابق',
      nextDevice: 'التالي',
      activeOnSystem: 'نشط الآن',
      switchToDevice: 'التبديل إلى هذا الجهاز',
      inspectDrivers: 'عرض التعريفات',
      jumpToDevice: 'الانتقال المباشر إلى جهاز',
      openLiveApp: 'فتح التطبيق',
      skipTour: 'تخطي',
      finishTour: 'إنهاء الجولة',
      pausedTitle: 'تم إيقاف الجولة مؤقتًا',
      deployHeading: 'أوضاع النشر',
      connectivityHeading: 'سياسة الاتصال',
      appearanceHeading: 'المظهر',
    },
  },
};

function detectInitialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY) as LanguageCode | null;
    if (saved && saved in DICTIONARIES) return saved;
  } catch {
    // Ignore storage errors
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    const base = navigator.language.toLowerCase().split('-')[0] as LanguageCode;
    if (base in DICTIONARIES) return base;
  }
  return 'en';
}

interface I18nContextValue {
  lang: LanguageCode;
  languageMeta: LanguageOption;
  t: TranslationStrings;
  setLang: (code: LanguageCode) => void;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  languageMeta: SUPPORTED_LANGUAGES[0],
  t: EN,
  setLang: () => {},
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>(detectInitialLanguage);

  const languageMeta = useMemo(
    () => SUPPORTED_LANGUAGES.find((l) => l.code === lang) ?? SUPPORTED_LANGUAGES[0],
    [lang]
  );

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = languageMeta.dir;
    }
  }, [lang, languageMeta.dir]);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      languageMeta,
      t: DICTIONARIES[lang] ?? EN,
      setLang: setLangState,
    }),
    [lang, languageMeta]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
      <Globe className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60A5FA] shrink-0" />
      {!compact && <span className="font-medium whitespace-nowrap">{t.common.language}</span>}
      <select
        aria-label={t.common.language}
        value={lang}
        onChange={(e) => setLang(e.target.value as LanguageCode)}
        className={`${
          compact ? 'h-7 px-1.5 text-[11px]' : 'h-8 px-2 text-xs'
        } rounded-md bg-white dark:bg-[#0E141E] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]/40`}
      >
        {SUPPORTED_LANGUAGES.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.nativeName}
          </option>
        ))}
      </select>
    </label>
  );
}
