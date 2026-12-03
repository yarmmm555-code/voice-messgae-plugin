import { findByProps } from "@vendetta/metro";
import { registerCommand } from "@vendetta/commands";
import { showToast } from "@vendetta/ui/toasts";
import { ApplicationCommandInputType, ApplicationCommandOptionType } from "@vendetta/commands/types";

// موديولات دسكورد الداخلية - إذا أي وحد منها طلع undefined بالكونسول،
// جرب console.log(findByProps("...")) بأسماء بديلة لين تحصل الصح
const DocumentPicker =
  findByProps("pickSingle", "pick") ??
  findByProps("pickDocument") ??
  findByProps("pickMultiple");

const UploadManager =
  findByProps("uploadFile", "CloudUpload") ??
  findByProps("promptToUpload") ??
  findByProps("startUpload");

const MessageActions = findByProps("sendMessage", "editMessage");

const IS_VOICE_MESSAGE_FLAG = 1 << 13;

function fakeWaveform(lengthBytes = 100) {
  const bytes = new Uint8Array(lengthBytes);
  for (let i = 0; i < lengthBytes; i++) {
    bytes[i] = 40 + Math.floor(Math.random() * 60); // تموج بسيط عشوائي يعطي شكل أحسن من خط مستوي
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function pickAndSendVoice(channelId) {
  if (!DocumentPicker) {
    showToast("ما حصلت موديول اختيار الملفات - شوف الكونسول");
    console.log("DocumentPicker not found");
    return;
  }
  if (!UploadManager) {
    showToast("ما حصلت موديول الرفع - شوف الكونسول");
    console.log("UploadManager not found");
    return;
  }

  try {
    const file = await DocumentPicker.pick({
      type: ["audio/*"],
    });

    if (!file) return;

    const durationSecs = file.duration ? Math.round(file.duration / 1000) : 5;

    const uploadFn =
      UploadManager.uploadFile ??
      UploadManager.promptToUpload ??
      UploadManager.startUpload;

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
    console.log("VoiceMessage plugin error:", e);
  }
}

let unregisterCommand;

export default {
  onLoad() {
    try {
      unregisterCommand = registerCommand({
        name: "voicenote",
        description: "ارسل ملف صوتي من جهازك كرسالة صوتية",
        type: ApplicationCommandInputType?.BUILT_IN ?? 1,
        options: [],
        execute: (args, ctx) => {
          pickAndSendVoice(ctx.channel.id);
        },
      });
      console.log("VoiceMessage plugin loaded");
    } catch (e) {
      console.log("VoiceMessage onLoad error:", e);
    }
  },
  onUnload() {
    unregisterCommand?.();
  },
};
