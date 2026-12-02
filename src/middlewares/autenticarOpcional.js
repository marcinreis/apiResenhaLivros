const jwt = require('jsonwebtoken');

// Para rotas públicas que mostram algo a mais quando há login (ex: a reação do usuário).
// Se o token for válido, coloca o usuário em req.usuario; se faltar ou for inválido, segue como anônimo.
function autenticarOpcional(req, res, next) {
  const [tipo, token] = (req.headers.authorization || '').split(' ');

  if (tipo === 'Bearer' && token) {
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.usuario = { id: payload.id, usuario: payload.usuario };
    } catch (erro) {
      // Token inválido ou expirado: trata como visitante anônimo
    }
  }

  next();
}

module.exports = autenticarOpcional;
