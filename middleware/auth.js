function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ message: "Please log in first." });
  }
  next();
}

function allowRoles(...roles) {
  return function(req, res, next) {
    if (!req.session.user) {
      return res.status(401).json({ message: "Please log in first." });
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ message: "You do not have permission for this action." });
    }
    next();
  };
}

module.exports = { requireLogin, allowRoles };
