if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .catch(error => console.error('GEOSOC app could not be installed for offline use:', error));
  }, { once: true });
}

let geosocInstallPrompt = null;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  geosocInstallPrompt = event;
  if (document.getElementById('install-geosoc-app')) return;
  const button = document.createElement('button');
  button.id = 'install-geosoc-app';
  button.type = 'button';
  button.className = 'fixed bottom-5 right-5 z-[60] rounded-full bg-gold-500 px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-gold-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-900';
  button.textContent = 'Install GEOSOC app';
  button.addEventListener('click', async () => {
    if (!geosocInstallPrompt) return;
    await geosocInstallPrompt.prompt();
    await geosocInstallPrompt.userChoice;
    geosocInstallPrompt = null;
    button.remove();
  });
  document.body.append(button);
});

window.addEventListener('appinstalled', () => {
  geosocInstallPrompt = null;
  document.getElementById('install-geosoc-app')?.remove();
});
