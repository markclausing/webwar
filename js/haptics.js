// Short haptic ticks for orders on phones (#3).
// Android: the Vibration API. iPhone: Safari has no Vibration API, but since iOS 18 toggling a
// switch control (<input type="checkbox" switch>) gives the system's haptic tick, also when the
// switch is hidden. A pattern becomes one tick per pulse.
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function iosTick() {
  const label = document.createElement('label');
  label.ariaHidden = 'true';
  label.style.display = 'none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  label.appendChild(input);
  document.head.appendChild(label);
  label.click();
  label.remove();
}

export function haptic(pattern = 12) {
  try {
    if (navigator.vibrate) { navigator.vibrate(pattern); return; }
    if (!IOS) return;
    const pulses = Array.isArray(pattern) ? Math.ceil(pattern.length / 2) : 1;
    iosTick();
    for (let i = 1; i < pulses; i++) setTimeout(iosTick, i * 110);
  } catch (e) { /* not allowed before a user gesture */ }
}
