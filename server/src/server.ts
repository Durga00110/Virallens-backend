import "dotenv/config";
import app from "./app.js";
import { connectDb } from "./models/db.js";

const port = Number(process.env.PORT || 8080);
connectDb().then(() => {
  app.listen(port, "0.0.0.0", () => console.log(`ViralLens API listening on ${port}`));
}).catch(error => {
  console.error("Failed to start API", error);
  process.exit(1);
});
