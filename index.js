  (function () {
  const metro = vendetta.metro;
  const findByProps = metro.findByProps;
  const findByStoreName = metro.findByStoreName;
  const { registerCommand } = vendetta.commands;
  const { showToast } = vendetta.ui.toasts;
  const storage = vendetta.plugin.storage;

  const IS_VOICE_MESSAGE_FLAG = 1 << 13;
  const AUDIO_RE = /\.(ogg|opus|mp3|m4a|wav|aac|flac)$/i;
  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

  function toBase64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : "=";
      out += i + 2 < bytes.length ? B64[n & 63] : "=";
    }
    return out;
  }

  function fakeWaveform(len = 100) {
    const bytes = [];
    for (let i = 0; i < len; i++) bytes.push(40 + Math.floor(Math.random() * 60));
    return toBase64(bytes);
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function errText(e) {
    try {
      if (e && e.message) return String(e.message);
      if (e && e.body) return (e.status || "") + " " + JSON.stringify(e.body).slice(0, 300);
      return JSON.stringify(e).slice(0, 300);
    } catch (x) {
      return String(e);
    }
  }

  function copyText(t) {
    try {
      const clip = findByProps("setString");
      if (clip) clip.setString(t);
    } catch (x) {}
  }

  function getPending(channelId) {
    let store;
    try { store = findByStoreName("UploadAttachmentStore"); } catch (e) {}
    if (!store) return { error: "UploadAttachmentStore" };
    for (let t = 0; t < 4; t++) {
      try {
        const list = store.getUploads(channelId, t);
        if (list && list.length) return { store, upload: list[0] };
      } catch (e) {}
    }
    return { store, error: "none" };
  }

  function estimateDuration(upload) {
    const size =
      upload &&
      ((upload.item && upload.item.file && upload.item.file.size) ||
        (upload.file && upload.file.size));
    return size ? Math.max(1, Math.round(size / 12000)) : 10;
  }

  async function sendAsVoice(channelId) {
    const { upload, error } = getPending(channelId);
    if (!upload) {
      showToast(
        error === "none"
          ? "أرفق ملف صوتي من زر + ثم اكتب الأمر"
          : "Missing: " + error
      );
      return;
    }
    const RestAPI = findByProps("getAPIBaseURL", "get");
    if (!RestAPI) {
      showToast("Missing: RestAPI");
      return;
    }
    try {
      showToast("جاري الرفع...");
      if (!upload.uploadedFilename) {
        const r = upload.upload();
        if (r && r.then) await r;
        for (let i = 0; i < 120 && !upload.uploadedFilename; i++) {
          if (upload.status === "ERROR" || upload.status === "CANCELED") {
            throw new Error("upload " + upload.status);
          }
          await sleep(500);
        }
      }
      if (!upload.uploadedFilename) throw new Error("upload not completed");

      await RestAPI.post({
        url: "/channels/" + channelId + "/messages",
        body: {
          content: "",
          flags: IS_VOICE_MESSAGE_FLAG,
          sticker_ids: [],
          type: 0,
          attachments: [
            {
              id: "0",
              filename: upload.filename || "voice-message.ogg",
              uploaded_filename: upload.uploadedFilename,
              waveform: fakeWaveform(),
              duration_secs: estimateDuration(upload),
            },
          ],
        },
      });
      try { upload.removeFromMsgDraft(); } catch (e) {}
      showToast("تم إرسال الرسالة الصوتية ✅");
    } catch (e) {
      const t = errText(e);
      copyText(t);
      showToast("فشل: " + t.slice(0, 120));
      console.log("VoiceMessage error:", t);
    }
  }

  let unpatchSend;

  function patchSend() {
    const RestAPI = findByProps("getAPIBaseURL", "get");
    if (!RestAPI) return false;
    unpatchSend = vendetta.patcher.before("post", RestAPI, (args) => {
      try {
        if (!storage.enabled) return;
        const req = args && args[0];
        if (!req || typeof req.url !== "string") return;
        const m = /^\/channels\/(\d+)\/messages$/.exec(req.url);
        if (!m) return;
        const body = req.body;
        if (!body || !body.attachments || body.attachments.length !== 1) return;
        const a = body.attachments[0];
        if (!AUDIO_RE.test(String(a.filename || ""))) return;
        const p = getPending(m[1]);
        a.waveform = fakeWaveform();
        a.duration_secs = estimateDuration(p.upload);
        body.flags = (body.flags || 0) | IS_VOICE_MESSAGE_FLAG;
        body.content = "";
      } catch (e) {
        console.log("VoiceMessage patch error:", e);
      }
    });
    return true;
  }

  function Settings() {
    const React = vendetta.metro.common.React;
    try { vendetta.storage.useProxy(storage); } catch (e) {}
    const label = "تحويل الملفات الصوتية إلى رسائل صوتية";
    const sub = "فعّلها قبل إرسال فويس، واقفلها لإرسال الصوت كملف عادي";
    const Forms = (vendetta.ui.components && vendetta.ui.components.Forms) || {};
    if (Forms.FormSection && Forms.FormSwitchRow) {
      return React.createElement(
        Forms.FormSection,
        { title: "Voice Message" },
        React.createElement(Forms.FormSwitchRow, {
          label: label,
          subLabel: sub,
          value: !!storage.enabled,
          onValueChange: (v) => { storage.enabled = v; },
        })
      );
    }
    const RN = vendetta.metro.common.ReactNative;
    return React.createElement(
      RN.View,
      { style: { padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" } },
      React.createElement(RN.Text, { style: { color: "#999", flex: 1, marginRight: 12 } }, label + "\n" + sub),
      React.createElement(RN.Switch, {
        value: !!storage.enabled,
        onValueChange: (v) => { storage.enabled = v; },
      })
    );
  }

  function debugReport(channelId) {
    const lines = [];
    lines.push("enabled: " + !!storage.enabled);
    try {
      lines.push("patched: " + !!unpatchSend);
      lines.push("RestAPI: " + !!findByProps("getAPIBaseURL", "get"));
      const p = getPending(channelId);
      if (p.upload) {
        const u = p.upload;
        lines.push("upload keys: " + Object.keys(u).join("/"));
        lines.push("status=" + u.status + " filename=" + u.filename + " uploaded=" + u.uploadedFilename);
      } else {
        lines.push("pending: " + p.error);
      }
    } catch (e) {
      lines.push("error: " + e);
    }
    return lines.join("\n");
  }

  let unregisterCommand;
  let unregisterDebug;

  function cmd(name, desc, execute) {
    return registerCommand({
      name: name,
      displayName: name,
      description: desc,
      displayDescription: desc,
      options: [],
      applicationId: "-1",
      inputType: 1,
      type: 1,
      execute: execute,
    });
  }

  return {
    onLoad: () => {
      if (storage.enabled === undefined) storage.enabled = false;
      patchSend();
      unregisterCommand = cmd(
        "voicenote",
        "حوّل الملف الصوتي المرفق إلى رسالة صوتية",
        (args, ctx) => {
          sendAsVoice(ctx.channel.id);
        }
      );
      unregisterDebug = cmd("voicedebug", "debug report (copies to clipboard)", (args, ctx) => {
        const report = debugReport(ctx.channel.id);
        console.log(report);
        copyText(report);
        showToast("Report copied");
      });
    },
    onUnload: () => {
      if (unpatchSend) unpatchSend();
      if (unregisterCommand) unregisterCommand();
      if (unregisterDebug) unregisterDebug();
    },
    settings: Settings,
  };
})()
