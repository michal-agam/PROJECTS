// מה שהדפדפן צריך לדעת כדי לעבוד בלי שהמבקר יביא מפתחות.
// מפתח המפות נראה בדפדפן ממילא, ולכן חייב להיות מוגבל בגוגל לכתובת האתר.
module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    mapsKey: process.env.MAPS_API_KEY || "",
    gemini: Boolean(process.env.GEMINI_API_KEY)
  });
};
