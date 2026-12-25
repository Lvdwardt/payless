import { Site } from "@/types";

export const standaard: Site = {
  "www.standaard.be": {
    removeRules: [
      "header",
      "footer",
      "div:has(nav):not(:has(main))",
      "div:has(main) ~ div",
    ],
  },
};
