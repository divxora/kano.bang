import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E2E0] bg-white px-3 py-1.5 text-xs font-medium text-[#141517] whitespace-nowrap shrink-0 transition-colors hover:bg-[#ECECEB] dark:border-[#26292E] dark:bg-[#15171A] dark:text-[#F2F3F4] dark:hover:bg-[#24282E]"
      >
        <Download className="h-3.5 w-3.5" />
        Install app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E2E0] bg-white px-3 py-1.5 text-xs font-medium text-[#141517] whitespace-nowrap shrink-0 transition-colors hover:bg-[#ECECEB] dark:border-[#26292E] dark:bg-[#15171A] dark:text-[#F2F3F4] dark:hover:bg-[#24282E]"
        >
          <Download className="h-3.5 w-3.5" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install Kano on iOS"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#E2E2E0] bg-white p-6 shadow-2xl dark:border-[#26292E] dark:bg-[#15171A]">
              <h3 className="font-display text-base font-semibold text-[#141517] dark:text-[#F2F3F4]">
                Add Kano to Home Screen
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5C5F66] dark:text-[#9BA0A8]">
                1. Tap the <strong>Share</strong> button in Safari.
                <br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#141517] py-2.5 text-xs font-medium text-white hover:bg-[#2A2C30] dark:bg-[#F2F3F4] dark:text-[#0D0E10]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
