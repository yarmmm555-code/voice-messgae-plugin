  (function () {
  const { findByProps } = vendetta.metro;
  const { registerCommand } = vendetta.commands;
  const { showToast } = vendetta.ui.toasts;

  const DocumentPicker =
    findByProps("pickSingle", "pick") ??
    findByProps("pickDocument");

  const UploadManager =
    findByProps("uploadFile", "CloudUpload") ??
    findByProps("promptToUpload");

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

  async function pickAndSendVoice(channelId) {
    if (!DocumentPicker || !UploadManager) {
      showToast(
        "Missing: " +
          (!DocumentPicker ? "DocumentPicker " : "") +
          (!UploadManager ? "UploadManager" : "")
      );
      return;
    }

    try {
      const picked = await DocumentPicker.pick({ type: ["audio/*"] });
      const file = Array.isArray(picked) ? picked[0] : picked;
      if (!file) return;

      const durationSecs = file.duration ? Math.round(file.duration / 1000) : 5;
      const uploadFn = UploadManager.uploadFile ?? UploadManager.promptToUpload;

      await uploadFn({
        channelId,
        file: {
          uri: file.uri,
          name: file.name ?? "voice-message.ogg",
          type: file.type ?? "audio/ogg",
        },
        flags: IS_VOICE_MESSAGE_FLAG,
        waveform: fakeWaveform(),
        durationSecs,
      });

      showToast("تم إرسال الرسالة الصوتية ✅");
    } catch (e) {
      showToast("فشل: " + (e?.message ?? "خطأ غير معروف"));
      console.log("VoiceMessage error:", e);
    }
  }

  function debugReport() {
    const lines = [];
    try {
      const RN = vendetta.metro.common.ReactNative;
      const NM = (RN && RN.NativeModules) || {};
      const keys = Object.keys(NM).filter((k) => /doc|pick|file|upload|audio|media/i.test(k));
      lines.push("NativeModules: " + keys.join(", "));
    } catch (e) {
      lines.push("NativeModules error: " + e);
    }
    const names = ["CloudUpload", "DocumentPicker", "UploadManager", "FilePicker", "MediaPicker"];
    for (const n of names) {
      let r = false;
      try { r = !!vendetta.metro.findByName(n, false); } catch (e) {}
      lines.push("name " + n + ": " + r);
    }
    const sets = [
      ["uploadFile"], ["promptToUpload"], ["pickSingle"], ["pickDocument"],
      ["pick"], ["CloudUpload"], ["uploadLocalFiles"], ["openDocumentPicker"],
      ["getDocumentAsync"], ["launchImageLibrary"], ["sendMessage", "uploadAttachments"],
    ];
    for (const p of sets) {
      let m;
      try { m = findByProps(...p); } catch (e) {}
      lines.push("props " + p.join("+") + ": " + (m ? Object.keys(m).slice(0, 10).join("/") : "no"));
    }
    try {
      const CU = findByProps("CloudUpload");
      const C = CU && CU.CloudUpload;
      if (C) {
        lines.push("CloudUpload proto: " + Object.getOwnPropertyNames(C.prototype).join("/"));
        lines.push("CloudUpload ctor: " + String(C).slice(0, 500));
        lines.push("CloudUploadStatus: " + JSON.stringify(CU.CloudUploadStatus));
      }
    } catch (e) {
      lines.push("CU error: " + e);
    }
    try {
      const RN2 = findByProps("NativeModules");
      const NM2 = (RN2 && RN2.NativeModules) || {};
      const k2 = Object.keys(NM2).filter((k) => /doc|pick|file|upload|audio|media|share|dcd/i.test(k));
      lines.push("NM2: " + k2.slice(0, 60).join(", "));
    } catch (e) {
      lines.push("NM2 error: " + e);
    }
    try {
      const mods = vendetta.metro.modules || globalThis.modules || {};
      const re = /^(pickDocument|pickSingle|pickMultiple|openDocumentPicker|launchDocumentPicker|uploadLocalFiles|uploadFiles|promptToUpload|uploadAttachments|getDocumentAsync)$/;
      let found = 0;
      for (const id of Object.keys(mods)) {
        if (found > 15) break;
        const m = mods[id];
        if (!m || !m.isInitialized) continue;
        const ex = m.publicModule && m.publicModule.exports;
        if (!ex) continue;
        for (const holder of [ex, ex.default]) {
          if (!holder) continue;
          let ks;
          try { ks = Object.keys(holder).filter((k) => re.test(k)); } catch (e) { continue; }
          if (ks.length) { found++; lines.push("mod " + id + ": " + ks.join("/")); }
        }
      }
      lines.push("scan found: " + found);
    } catch (e) {
      lines.push("scan error: " + e);
    }
    try {
      const ex = globalThis.expo && globalThis.expo.modules;
      let list = "none";
      if (ex) {
        let ks = Object.keys(ex);
        if (!ks.length) ks = Object.getOwnPropertyNames(ex);
        list = ks.join(", ");
      }
      lines.push("expo modules: " + list);
    } catch (e) {
      lines.push("expo error: " + e);
    }
    try {
      const p = globalThis.nativeModuleProxy;
      let list = "none";
      if (p) {
        let ks = Object.getOwnPropertyNames(p);
        list = ks.filter((k) => /doc|pick|file|upload|audio|media|dcd/i.test(k)).join(", ") + " (total " + ks.length + ")";
      }
      lines.push("nativeModuleProxy: " + list);
    } catch (e) {
      lines.push("nmp error: " + e);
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

  return {
    onLoad: () => {
      unregisterCommand = registerCommand({
        name: "voicenote",
        displayName: "voicenote",
        description: "ارسل ملف صوتي من جهازك كرسالة صوتية",
        displayDescription: "ارسل ملف صوتي من جهازك كرسالة صوتية",
        options: [],
        applicationId: "-1",
        inputType: 1,
        type: 1,
        execute: (args, ctx) => {
          pickAndSendVoice(ctx.channel.id);
        },
      });
      unregisterDebug = registerCommand({
        name: "voicedebug",
        displayName: "voicedebug",
        description: "debug report (copies to clipboard)",
        displayDescription: "debug report (copies to clipboard)",
        options: [],
        applicationId: "-1",
        inputType: 1,
        type: 1,
        execute: () => {
          const report = debugReport();
          console.log(report);
          try {
            const clip = findByProps("setString");
            if (clip) clip.setString(report);
            showToast("Report copied");
          } catch (e) {
            showToast("Report failed: " + e);
          }
        },
      });
    },
    onUnload: () => {
      if (unregisterCommand) unregisterCommand();
      if (unregisterDebug) unregisterDebug();
    },
  };
})()
