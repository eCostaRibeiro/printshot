const VIEWPORT = { width: 1280, height: 768 };
const DEBUGGER_VERSION = "1.3";
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const toBase64 = (value) => {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
};

async function captureTab(tab) {
  if (!tab || tab.id === undefined) {
    console.error("PrintShot: não foi possível identificar a aba ativa.");
    return;
  }

  const target = { tabId: tab.id };
  let attached = false;
  let overlayAdded = false;
  let screenshotData;
  let filename;
  let metadataData;
  let metadataFilename;
  const overlayId = `printshot-overlay-${Date.now()}`;

  try {
    await chrome.debugger.attach(target, DEBUGGER_VERSION);
    attached = true;

    await chrome.debugger.sendCommand(target, "Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: false,
      screenWidth: VIEWPORT.width,
      screenHeight: VIEWPORT.height
    });

    await delay(300);
    const capturedAt = new Date().toISOString();
    const environmentResult = await chrome.debugger.sendCommand(target, "Runtime.evaluate", {
      expression: `(() => {
        const hints = navigator.userAgentData;
        return {
          userAgent: navigator.userAgent,
          platform: hints?.platform || navigator.platform || "Indisponível",
          userAgentData: hints ? {
            brands: hints.brands,
            mobile: hints.mobile,
            platform: hints.platform
          } : null
        };
      })()`,
      returnByValue: true
    });
    if (environmentResult.exceptionDetails || !environmentResult.result?.value?.userAgent) {
      throw new Error("Não foi possível obter as informações do navegador.");
    }

    const environment = environmentResult.result.value;
    const browserSignatures = [
      { name: "Edge", pattern: /Edg(?:e|A|iOS)?\/([\d.]+)/ },
      { name: "Opera", pattern: /OPR\/([\d.]+)/ },
      { name: "Chromium", pattern: /Chromium\/([\d.]+)/ },
      { name: "Chrome", pattern: /Chrome\/([\d.]+)/ },
      { name: "Firefox", pattern: /Firefox\/([\d.]+)/ },
      { name: "Safari", pattern: /Version\/([\d.]+).*Safari\// }
    ];
    const browserMatch = browserSignatures
      .map(({ name, pattern }) => {
        const match = environment.userAgent.match(pattern);
        return match ? { name, version: match[1] } : null;
      })
      .find(Boolean);
    const browser = browserMatch || { name: "Desconhecido", version: "indisponível" };
    const metadata = {
      capturedAt,
      page: {
        title: tab.title || "Título indisponível",
        url: tab.url || "URL indisponível"
      },
      viewport: { ...VIEWPORT, unit: "CSS pixels" },
      environment: {
        browser,
        platform: environment.platform,
        userAgent: environment.userAgent,
        userAgentData: environment.userAgentData
      }
    };
    const stampText = `CAPTURADO EM ${capturedAt} | VIEWPORT ${VIEWPORT.width}x${VIEWPORT.height} | ${browser.name} ${browser.version} | ${environment.platform}`;
    const overlayExpression = `(() => {
      const host = document.createElement("div");
      host.id = ${JSON.stringify(overlayId)};
      host.style.setProperty("all", "initial", "important");
      host.style.setProperty("position", "fixed", "important");
      host.style.setProperty("inset", "auto 0 0 0", "important");
      host.style.setProperty("width", "100vw", "important");
      host.style.setProperty("z-index", "2147483647", "important");
      host.style.setProperty("pointer-events", "none", "important");

      const shadow = host.attachShadow({ mode: "closed" });
      const style = document.createElement("style");
      style.textContent = \`
        section {
          box-sizing: border-box;
          max-height: 112px;
          overflow: hidden;
          padding: 9px 14px;
          background: rgba(15, 23, 42, .92);
          color: #fff;
          font: 12px/1.4 Arial, sans-serif;
          overflow-wrap: anywhere;
        }
        div + div { margin-top: 2px; }
        .stamp { font-weight: 700; }
      \`;
      const panel = document.createElement("section");
      const stamp = document.createElement("div");
      stamp.className = "stamp";
      stamp.textContent = ${JSON.stringify(stampText)};
      const title = document.createElement("div");
      title.textContent = ${JSON.stringify(`Página: ${metadata.page.title}`)};
      const url = document.createElement("div");
      url.textContent = ${JSON.stringify(`URL: ${metadata.page.url}`)};
      panel.append(stamp, title, url);
      shadow.append(style, panel);
      document.documentElement.append(host);
      return true;
    })()`;
    const overlayResult = await chrome.debugger.sendCommand(target, "Runtime.evaluate", {
      expression: overlayExpression,
      returnByValue: true
    });
    if (overlayResult.exceptionDetails || overlayResult.result?.value !== true) {
      throw new Error("Não foi possível inserir os metadados na imagem.");
    }
    overlayAdded = true;
    await delay(100);

    const screenshot = await chrome.debugger.sendCommand(target, "Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: true,
      clip: {
        x: 0,
        y: 0,
        width: VIEWPORT.width,
        height: VIEWPORT.height,
        scale: 1
      }
    });
    screenshotData = screenshot.data;
    filename = `PrintShot_${capturedAt.replace(/[:.]/g, "-")}.png`;
    metadataFilename = filename.replace(/\.png$/, ".json");
    metadataData = toBase64(JSON.stringify(metadata, null, 2));
  } catch (error) {
    console.error("PrintShot: falha ao capturar a aba.", error);
  } finally {
    if (attached && overlayAdded) {
      try {
        await chrome.debugger.sendCommand(target, "Runtime.evaluate", {
          expression: `document.getElementById(${JSON.stringify(overlayId)})?.remove()`,
          returnByValue: true
        });
      } catch (error) {
        console.error("PrintShot: não foi possível remover os metadados da aba.", error);
      }
    }

    if (attached) {
      try {
        await chrome.debugger.sendCommand(target, "Emulation.clearDeviceMetricsOverride");
      } catch (error) {
        console.error("PrintShot: não foi possível restaurar as dimensões da aba.", error);
      }

      try {
        await chrome.debugger.detach(target);
      } catch (error) {
        console.error("PrintShot: não foi possível encerrar a sessão de depuração.", error);
      }
    }
  }

  if (screenshotData && filename) {
    try {
      await chrome.downloads.download({
        url: `data:image/png;base64,${screenshotData}`,
        filename,
        saveAs: false
      });
    } catch (error) {
      console.error("PrintShot: não foi possível salvar a imagem nos downloads.", error);
      return;
    }

    try {
      await chrome.downloads.download({
        url: `data:application/json;base64,${metadataData}`,
        filename: metadataFilename,
        saveAs: false
      });
    } catch (error) {
      console.error("PrintShot: não foi possível salvar o arquivo de metadados.", error);
    }
  }
}

chrome.action.onClicked.addListener(captureTab);
