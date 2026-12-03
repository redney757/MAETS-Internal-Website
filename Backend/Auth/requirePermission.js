export function requirePermission(permissionKey) {
  if (typeof permissionKey !== 'string' || !/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/.test(permissionKey)) {
    throw new TypeError('requirePermission requires a valid permission key');
  }

  return (req, res, next) => {
    const user = req.session?.user;
    if (!user) {
      return res.status(401).json({ message: 'Not authenticated' });
    }

    if (!Array.isArray(user.permissions) || !user.permissions.includes(permissionKey)) {
      return res.status(403).json({ message: 'Insufficient permissions' });
    }

    return next();
  };
}
