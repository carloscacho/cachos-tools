// Cacho's Tools — service worker
// Só abre o painel lateral ao clicar no ícone. Todo o trabalho acontece no
// painel (sidepanel.html) e nos scripts injetados nas páginas.

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
});

chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
});
