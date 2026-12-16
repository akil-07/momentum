export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }
  try {
    const { base64, mime, images, provider, apiKey, prompt } = req.body || {}
    const key = String(apiKey || '').replace(/\s+/g, '')
    if (!key) return res.status(400).json({ error: 'Missing API key' })
    const imgs = Array.isArray(images) && images.length
      ? images.filter(x => x?.base64).map(x => ({ base64: String(x.base64), mime: String(x.mime || 'image/jpeg') }))
      : (base64 ? [{ base64: String(base64), mime: String(mime || 'image/jpeg') }] : [])
    if (!imgs.length) return res.status(400).json({ error: 'Missing image data' })

    if (provider === 'openai') {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              ...imgs.map(im => ({ type: 'image_url', image_url: { url: `data:${im.mime};base64,${im.base64}` } })),
            ],
          }],
        }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) return res.status(r.status).json({ error: data?.error?.message || `OpenAI error (${r.status})` })
      return res.status(200).json({ text: data.choices?.[0]?.message?.content || '' })
    }

    // Gemini: allow 7.5s for vision analysis; only cascade within Vercel's 10s budget
    const retryStatuses = new Set([404, 429, 500, 502, 503, 504])
    const startedAt = Date.now()
    let lastStatus = 500
    let lastError = 'Gemini request failed'
    for (const model of ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite']) {
      const remaining = 9000 - (Date.now() - startedAt)
      if (remaining < 1500) break
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`
      const genCfg = {
        temperature: 0,
        responseMimeType: 'application/json',
        ...(model.startsWith('gemini-2.5-') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      }
      try {
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(Math.min(7500, remaining)),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }, ...imgs.map(im => ({ inline_data: { mime_type: im.mime, data: im.base64 } }))] }],
            generationConfig: genCfg,
          }),
        })
        const data = await r.json().catch(() => ({}))
        if (r.ok) {
          return res.status(200).json({ text: data.candidates?.[0]?.content?.parts?.[0]?.text || '' })
        }
        lastStatus = r.status
        lastError = data?.error?.message || `Gemini error (${r.status})`
        if (!retryStatuses.has(r.status)) {
          return res.status(r.status).json({ error: lastError })
        }
      } catch (e) {
        lastStatus = 504
        lastError = e?.message || 'Gemini request timed out'
      }
    }
    return res.status(lastStatus).json({ error: lastError })
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Vision proxy error' })
  }
}
