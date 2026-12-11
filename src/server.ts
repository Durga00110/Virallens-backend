import "dotenv/config";
import app from "./app.js";
import { connectDb } from "./models/db.js";

const port = Number(process.env.PORT || 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port");
}
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters");
}

connectDb()
  .then(() => {
    app.listen(port, "0.0.0.0", () =>
      console.log(`ViralLens API listening on ${port}`),
    );
  })
  .catch((error) => {
    console.error("Failed to start API", error);
    process.exit(1);
  });
