  (function () {
  const metro = vendetta.metro;
  const findByProps = metro.findByProps;
  const findByStoreName = metro.findByStoreName;
  const { registerCommand } = vendetta.commands;
  const { showToast } = vendetta.ui.toasts;

  const IS_VOICE_MESSAGE_FLAG = 1 << 13;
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

      const size =
        (upload.item && upload.item.file && upload.item.file.size) ||
        (upload.file && upload.file.size);
      const duration = size ? Math.max(1, Math.round(size / 12000)) : 10;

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
              duration_secs: duration,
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

  function debugReport(channelId) {
    const lines = [];
    try {
      const s = findByStoreName("UploadAttachmentStore");
      lines.push("store: " + !!s);
      if (s) {
        lines.push("methods: " + Object.getOwnPropertyNames(Object.getPrototypeOf(s)).join("/"));
      }
    } catch (e) {
      lines.push("store error: " + e);
    }
    try {
      const p = getPending(channelId);
      if (p.upload) {
        const u = p.upload;
        lines.push("upload keys: " + Object.keys(u).join("/"));
        lines.push("status=" + u.status + " filename=" + u.filename + " uploaded=" + u.uploadedFilename);
      } else {
        lines.push("pending: " + p.error);
      }
    } catch (e) {
      lines.push("pending error: " + e);
    }
    try {
      lines.push("RestAPI: " + !!findByProps("getAPIBaseURL", "get"));
    } catch (e) {
      lines.push("RestAPI error: " + e);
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
        try {
          const clip = findByProps("setString");
          if (clip) clip.setString(report);
          showToast("Report copied");
        } catch (e) {
          showToast("Report failed: " + e);
        }
      });
    },
    onUnload: () => {
      if (unregisterCommand) unregisterCommand();
      if (unregisterDebug) unregisterDebug();
    },
  };
})()
