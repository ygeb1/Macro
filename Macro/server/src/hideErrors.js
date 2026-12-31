const MESSAGE = "Something went wrong. Please try again.";

// Logs server errors and sends visitors a general message
export function hideErrors(req, res, next) {
  const json = res.json;
  res.json = body => {
    if (res.statusCode < 500 || !body?.error) return json.call(res, body);
    console.error(`${req.method} ${req.originalUrl.split("?")[0]} failed:`, body.error);
    return json.call(res, { error: MESSAGE });
  };
  next();
}

// Catches errors that no route handled
export function handleErrors(err, req, res, next) {
  if (res.headersSent) return next(err);
  const isBadRequest = err.status >= 400 && err.status < 500;
  res.status(isBadRequest ? err.status : 500);
  res.json({ error: isBadRequest ? "The request couldn't be read" : err.message });
}
