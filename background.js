// The toolbar button opens twitchpad's side panel. When the extension is installed, updated or reloaded, Twitch tabs that
// are already open get it too (no refresh needed): the content scripts are injected into them again, and the copy that
// was running there stops itself.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((e) => console.error(e));

async function inject() {
  const files = chrome.runtime.getManifest().content_scripts[0].js;
  const tabs = await chrome.tabs.query({ url: "https://www.twitch.tv/*" });
  for (const t of tabs) chrome.scripting.executeScript({ target: { tabId: t.id }, files }).catch(() => {});
}
chrome.runtime.onInstalled.addListener(inject);
chrome.runtime.onMessage.addListener((m) => { if (m && m.type === "reinject") inject(); });   // the panel, in development
