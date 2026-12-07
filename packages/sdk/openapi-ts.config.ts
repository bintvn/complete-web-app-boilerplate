import { defineConfig } from "@hey-api/openapi-ts";

export default defineConfig({
  input: "../../apps/backend/dist/openapi.json",
  output: {
    path: "./src",
  },
  plugins: ["@hey-api/client-fetch", "@hey-api/typescript", "@hey-api/sdk"],
});
