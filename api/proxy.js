export default async function handler(req, res) {
  // Pega a URL de destino que o app enviou
  const targetUrl = req.query.url;

  if (!targetUrl) {
    return res.status(400).json({ error: 'Falta o parâmetro url' });
  }

  try {
    // A função da Vercel faz a requisição para o servidor Xtream
    const response = await fetch(targetUrl);
    const data = await response.text();

    // Adiciona os cabeçalhos CORS para o navegador aceitar a resposta
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Content-Type', 'application/json');

    res.status(200).send(data);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao buscar a URL de destino' });
  }
}
