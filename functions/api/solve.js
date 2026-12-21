
export async function onRequestPost({ request, env }) {
  try {
    if (!env.AI) {
      return Response.json(
        { error: "محرك الذكاء الاصطناعي غير مربوط بالخادم بعد." },
        { status: 503 }
      );
    }

    const form = await request.formData();
    const image = form.get("image");
    const instruction = String(form.get("instruction") || "").trim();

    if (!image || typeof image.arrayBuffer !== "function") {
      return Response.json(
        { error: "لم يتم إرسال صورة صحيحة." },
        { status: 400 }
      );
    }

    if (!image.type.startsWith("image/")) {
      return Response.json(
        { error: "الملف المرسل ليس صورة." },
        { status: 400 }
      );
    }

    if (image.size > 5 * 1024 * 1024) {
      return Response.json(
        { error: "حجم الصورة أكبر من 5 ميجابايت." },
        { status: 413 }
      );
    }

    if (!instruction) {
      return Response.json(
        { error: "اكتب المطلوب من الصورة." },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await image.arrayBuffer());

    let binary = "";
    const chunkSize = 0x8000;

    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(
        ...bytes.subarray(i, i + chunkSize)
      );
    }

    const imageBase64 =
      `data:${image.type};base64,${btoa(binary)}`;

    const prompt = `
أنت مساعد متخصص في الرسم الهندسي التعليمي.

حلل الصورة المرفقة ونفذ طلب الطالب التالي:
${instruction}

قواعد مهمة:
- لا تخترع أبعادًا أو خطوطًا غير موجودة.
- إذا كانت الصورة غير واضحة أو المعطيات ناقصة، اطلب توضيحًا.
- اشرح خطوات الإنشاء الهندسي بالعربية.
- أعد النتيجة في JSON صالح فقط، دون Markdown.
- الإحداثيات نسبية من 0 إلى 1.
- اجعل x1 وx2 وy1 وy2 إحداثيات الخطوط.
- لا تدّعِ أن الرسم دقيق إذا لم تسمح المعطيات بذلك.

التنسيق المطلوب:
{
  "explanation": "شرح النتيجة",
  "needs_clarification": false,
  "clarification_question": "",
  "steps": [
    {
      "title": "عنوان الخطوة",
      "explanation": "شرح الخطوة",
      "draw": [
        {
          "type": "line",
          "x1": 0.1,
          "y1": 0.2,
          "x2": 0.8,
          "y2": 0.2
        }
      ]
    }
  ],
  "drawing": {
    "lines": [
      {
        "x1": 0.1,
        "y1": 0.2,
        "x2": 0.8,
        "y2": 0.2
      }
    ]
  }
}

في حالة نقص المعلومات، اجعل steps و drawing.lines فارغتين.
`;

    const result = await env.AI.run(
      "@cf/meta/llama-3.2-11b-vision-instruct",
      {
        messages: [
          {
            role: "user",
            content: prompt
          }
        ],
        image: imageBase64,
        max_tokens: 3000,
        temperature: 0.1
      }
    );

    const raw = result.response || "";

    const cleaned = raw
      .replace(/```json/gi, "")
      .replace(/```/g, "")
      .trim();

    let answer;

    try {
      answer = JSON.parse(cleaned);
    } catch {
      return Response.json(
        {
          error: "وصل تحليل الصورة لكن تعذّر تحويله إلى رسم منظم. جرّب صورة أوضح.",
          explanation: raw
        },
        { status: 502 }
      );
    }

    return Response.json(answer);

  } catch (error) {
    return Response.json(
      {
        error: "حدث خطأ أثناء تحليل الصورة.",
        details: String(error.message || error)
      },
      { status: 500 }
    );
  }
}


