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

  let unregisterCommand;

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
    },
    onUnload: () => {
      if (unregisterCommand) unregisterCommand();
    },
  };
})()
