const DEFAULT_SERVER_URL = "https://autoflip.everonlab.in";

async function getConfig() {
  const data = await chrome.storage.local.get([
    "serverUrl",
    "session",
    "user",
    "sellerAccounts",
    "activeAccountId",
  ]);
  return {
    serverUrl: (data.serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, ""),
    session: data.session || null,
    user: data.user || null,
    sellerAccounts: data.sellerAccounts || [],
    activeAccountId: data.activeAccountId || "",
  };
}

async function refreshAccessToken() {
  const { serverUrl, session } = await getConfig();
  if (!session || !session.refresh_token) return null;

  const res = await fetch(`${serverUrl}/api/ext/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });

  if (!res.ok) {
    await chrome.storage.local.remove(["session", "user", "sellerAccounts"]);
    return null;
  }

  const json = await res.json();
  await chrome.storage.local.set({
    session: json.session,
    user: json.user,
  });
  return json.session;
}

async function apiRequest(path, options = {}, retried = false) {
  const cfg = await getConfig();
  let session = cfg.session;
  if (!session || !session.access_token) {
    throw new Error("Not signed in. Please sign in first.");
  }

  if (session.expires_at && Date.now() / 1000 > session.expires_at - 60) {
    const refreshed = await refreshAccessToken();
    if (refreshed) session = refreshed;
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session.access_token}`,
    ...(options.headers || {}),
  };

  const res = await fetch(`${cfg.serverUrl}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !retried) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiRequest(path, options, true);
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(json.error || `Request failed (${res.status})`);
    error.code = json.code || "";
    throw error;
  }
  return json;
}

async function fetchImageDataUrls(images) {
  const results = [];
  for (const img of images || []) {
    if (!img || !img.url) continue;
    if (img.url.startsWith("data:image")) {
      results.push({ ...img, dataUrl: img.url });
      continue;
    }
    try {
      const resp = await fetch(img.url);
      if (!resp.ok) continue;
      const blob = await resp.blob();
      const buffer = await blob.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);
      results.push({
        ...img,
        dataUrl: `data:${blob.type || "image/jpeg"};base64,${base64}`,
      });
    } catch {
      // Skip unreachable image
    }
  }
  return results;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case "AUTH_STATUS": {
          const cfg = await getConfig();
          if (!cfg.session?.access_token) {
            sendResponse({ ok: true, authenticated: false, serverUrl: cfg.serverUrl });
            return;
          }
          try {
            const me = await apiRequest("/api/ext/me");
            await chrome.storage.local.set({
              user: me.user,
              sellerAccounts: me.seller_accounts || [],
            });
            const defaultAcc =
              (me.seller_accounts || []).find((a) => a.is_default) ||
              (me.seller_accounts || [])[0];
            const activeAccountId =
              cfg.activeAccountId &&
              (me.seller_accounts || []).some((a) => a.id === cfg.activeAccountId)
                ? cfg.activeAccountId
                : defaultAcc?.id || "";

            if (activeAccountId !== cfg.activeAccountId) {
              await chrome.storage.local.set({ activeAccountId });
            }

            sendResponse({
              ok: true,
              authenticated: true,
              serverUrl: cfg.serverUrl,
              user: me.user,
              sellerAccounts: me.seller_accounts || [],
              activeAccountId,
            });
          } catch {
            sendResponse({ ok: true, authenticated: false, serverUrl: cfg.serverUrl });
          }
          return;
        }

        case "AUTH_LOGIN": {
          const serverUrl = (message.serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, "");
          const res = await fetch(`${serverUrl}/api/ext/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              identifier: message.email,
              email: message.email,
              password: message.password,
            }),
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) {
            sendResponse({ ok: false, error: json.error || "Sign in failed." });
            return;
          }
          const accounts = json.seller_accounts || [];
          const defaultAcc = accounts.find((a) => a.is_default) || accounts[0];
          await chrome.storage.local.set({
            serverUrl,
            session: json.session,
            user: json.user,
            sellerAccounts: accounts,
            activeAccountId: defaultAcc?.id || "",
          });
          sendResponse({
            ok: true,
            serverUrl,
            user: json.user,
            sellerAccounts: accounts,
            activeAccountId: defaultAcc?.id || "",
          });
          return;
        }

        case "AUTH_LOGOUT": {
          await chrome.storage.local.remove([
            "session",
            "user",
            "sellerAccounts",
            "activeAccountId",
          ]);
          sendResponse({ ok: true });
          return;
        }

        case "SET_ACTIVE_ACCOUNT": {
          await chrome.storage.local.set({
            activeAccountId: message.accountId || "",
          });
          sendResponse({ ok: true });
          return;
        }

        case "FETCH_TEMPLATES": {
          const q = message.query ? `?q=${encodeURIComponent(message.query)}` : "";
          const data = await apiRequest(`/api/templates${q}`);
          sendResponse({ ok: true, templates: data.templates || [] });
          return;
        }

        case "LOOKUP_TEMPLATE": {
          const data = await apiRequest(
            `/api/templates/lookup?id=${encodeURIComponent(message.templateId || "")}`
          );
          sendResponse({ ok: true, template: data.template });
          return;
        }

        case "MARK_TEMPLATE_USED": {
          const data = await apiRequest("/api/templates/lookup", {
            method: "POST",
            body: JSON.stringify({ id: message.templateId }),
          });
          sendResponse({ ok: true, template: data.template });
          return;
        }

        case "SAVE_TEMPLATE": {
          const data = await apiRequest("/api/templates", {
            method: "POST",
            body: JSON.stringify(message.payload),
          });
          sendResponse({ ok: true, template: data.template });
          return;
        }

        case "LOG_LISTING": {
          const data = await apiRequest("/api/listings", {
            method: "POST",
            body: JSON.stringify(message.payload),
          });
          sendResponse({ ok: true, listing: data.listing });
          return;
        }

        case "FETCH_IMAGE_DATA_URLS": {
          const imageDataUrls = await fetchImageDataUrls(message.images || []);
          sendResponse({ ok: true, imageDataUrls });
          return;
        }

        default:
          sendResponse({ ok: false, error: `Unknown message type: ${message.type}` });
      }
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : "Extension request failed.",
        code: (err && err.code) || "",
      });
    }
  })();

  return true;
});
