
const express = require("express");
const twilio = require("twilio");
const OpenAI = require("openai");

const app = express();

app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const conversations = new Map();

app.get("/", (req, res) => {
  res.send("WhatsApp AI Agent is running!");
});

app.post("/whatsapp", async (req, res) => {
  try {
    const sender = req.body.From;
    const message = req.body.Body;

    if (!sender || !message) {
      return res.status(400).send("Invalid message");
    }

    const history = conversations.get(sender) || [];

    history.push({
      role: "user",
      content: message
    });

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `أنت مساعد تجاري ذكي. 
تحدث بالعربية بشكل طبيعي ومختصر.
افهم احتياج العميل، أجب عن أسئلته،
وساعده على الوصول إلى الخدمة المناسبة.
لا تخترع أسعارًا أو معلومات غير مؤكدة.
إذا لم تعرف الإجابة، قل إنك تحتاج إلى التحقق.`
        },
        ...history.slice(-12)
      ]
    });

    const reply =
      completion.choices[0].message.content ||
      "عذرًا، لم أتمكن من إعداد الرد.";

    history.push({
      role: "assistant",
      content: reply
    });

    conversations.set(sender, history.slice(-20));

    const twiml = new twilio.twiml.MessagingResponse();
    twiml.message(reply);

    res.type("text/xml").send(twiml.toString());

  } catch (error) {
    console.error("Error:", error.message);

    const twiml = new twilio.twiml.MessagingResponse();
    twiml.message("عذرًا، حدث خطأ مؤقت. حاول مرة أخرى لاحقًا.");

    res.type("text/xml").send(twiml.toString());
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
