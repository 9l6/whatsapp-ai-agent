
const express = require("express");
const twilio = require("twilio");

const app = express();

app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const conversations = new Map();

const SYSTEM_PROMPT = `
أنت مساعد تجاري ذكي.
تحدث بالعربية بشكل طبيعي ومختصر.
افهم احتياج العميل وساعده في الوصول إلى الخدمة المناسبة.
لا تخترع أسعارًا أو معلومات غير مؤكدة.
إذا لم تعرف الإجابة، قل إنك تحتاج إلى التحقق.
`;

app.get("/", (req, res) => {
  res.send("WhatsApp AI Agent is running!");
});

async function generateReply(history) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing");
  }

  const contents = history.map((item) => ({
    role: item.role === "assistant" ? "model" : "user",
    parts: [{ text: item.content }]
  }));

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }]
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 500
        }
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error?.message || `Gemini API error: ${response.status}`
    );
  }

  const reply = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();

  if (!reply) {
    throw new Error("Gemini returned an empty response");
  }

  return reply;
}

app.post("/whatsapp", async (req, res) => {
  const twiml = new twilio.twiml.MessagingResponse();

  try {
    const sender = req.body.From;
    const message = req.body.Body?.trim();

    if (!sender || !message) {
      return res.status(400).send("Invalid message");
    }

    if (message.length > 4000) {
      twiml.message("الرسالة طويلة جدًا. أرسل رسالة أقصر من فضلك.");
      return res.type("text/xml").send(twiml.toString());
    }

    const history = conversations.get(sender) || [];

    history.push({
      role: "user",
      content: message
    });

    const reply = await generateReply(history.slice(-12));

    history.push({
      role: "assistant",
      content: reply
    });

    conversations.set(sender, history.slice(-20));

    twiml.message(reply);
    return res.type("text/xml").send(twiml.toString());

  } catch (error) {
    console.error("WhatsApp error:", error.message);

    twiml.message(
      "عذرًا، حدث خطأ مؤقت. حاول مرة أخرى لاحقًا."
    );

    return res.type("text/xml").send(twiml.toString());
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
