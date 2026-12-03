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

function fakeWaveform(lengthBytes = 100) {
  const bytes = new Uint8Array(lengthBytes);
  for (let i = 0; i < lengthBytes; i++) {
    bytes[i] = 40 + Math.floor(Math.random() * 60);
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function pickAndSendVoice(channelId) {
  if (!DocumentPicker || !UploadManager) {
    showToast("ما حصلت الموديولات المطلوبة");
    console.log("DocumentPicker:", !!DocumentPicker, "UploadManager:", !!UploadManager);
    return;
  }

  try {
    const file = await DocumentPicker.pick({ type: ["audio/*"] });
    if (!file) return;

    const durationSecs = file.duration ? Math.round(file.duration / 1000) : 5;
    const uploadFn = UploadManager.uploadFile ?? UploadManager.promptToUpload;

    await uploadFn({
      channelId,
      file: { uri: file.uri, name: file.name ?? "voice-message.ogg", type: file.type ?? "audio/ogg" },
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

module.exports = {
  onLoad: () => {
    unregisterCommand = registerCommand({
      name: "voicenote",
      description: "ارسل ملف صوتي من جهازك كرسالة صوتية",
      execute: (args, ctx) => pickAndSendVoice(ctx.channel.id),
    });
  },
  onUnload: () => {
    unregisterCommand?.();
  },
};
