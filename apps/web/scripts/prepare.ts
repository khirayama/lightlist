import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { init, type ModuleInfos } from "license-checker-rseidelsohn";

export type LocaleTree = { [key: string]: string | LocaleTree };

const webRoot = resolve(import.meta.dirname, "..");
const sharedRoot = resolve(webRoot, "../../shared");

const writeJson = (path: string, value: string | object) =>
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

const syncLocales = () => {
  const locales: Record<string, LocaleTree> = JSON.parse(
    readFileSync(resolve(sharedRoot, "locales/locales.json"), "utf8"),
  );
  const localesDir = resolve(webRoot, "src/locales");
  rmSync(localesDir, { recursive: true, force: true });
  mkdirSync(localesDir, { recursive: true });
  for (const [language, translation] of Object.entries(locales)) {
    const { pushNotifications: _pushNotifications, ...rest } = translation;
    const pages = rest.pages;
    if (pages && typeof pages === "object") {
      const { index: _index, docs: _docs, ...appPages } = pages;
      writeJson(resolve(localesDir, `${language}.json`), {
        ...rest,
        pages: appPages,
      });
    } else {
      writeJson(resolve(localesDir, `${language}.json`), rest);
    }
  }
  writeJson(
    resolve(webRoot, "src/english-date-patterns.json"),
    locales.en.datePatterns,
  );
};

const generateLicenses = async () => {
  const outputDir = resolve(webRoot, "public/licenses");
  const outputPath = resolve(outputDir, "licenses.json");
  const manualLicensesPath = resolve(
    sharedRoot,
    "licenses/manual-licenses.json",
  );
  if (existsSync(outputPath)) {
    const outputMtime = statSync(outputPath).mtimeMs;
    const inputs = [
      resolve(webRoot, "package-lock.json"),
      manualLicensesPath,
      resolve(webRoot, "scripts/prepare.ts"),
    ];
    if (
      inputs.every(
        (path) => existsSync(path) && statSync(path).mtimeMs <= outputMtime,
      )
    ) {
      return;
    }
  }
  const packages: ModuleInfos = await promisify(init)({
    start: webRoot,
    production: true,
    customFormat: {
      name: "",
      version: "",
      licenses: "",
      repository: "",
      licenseText: "",
    },
  });
  const openSourceLicenses = Object.values(packages)
    .flatMap(({ name, version, licenses, repository, licenseText }) =>
      name
        ? [
            {
              name,
              version: version ?? "",
              license:
                typeof licenses === "string" && licenses ? licenses : "UNKNOWN",
              repository: repository || undefined,
              licenseText: licenseText?.trim() ?? "",
            },
          ]
        : [],
    )
    .sort((left, right) => left.name.localeCompare(right.name));
  mkdirSync(outputDir, { recursive: true });
  writeJson(outputPath, {
    openSourceLicenses,
    bundledLicenses: JSON.parse(readFileSync(manualLicensesPath, "utf8")),
  });
};

export const prepareAssets = async () => {
  syncLocales();
  await generateLicenses();
};

if (import.meta.main) {
  if (process.argv.includes("--locales-only")) {
    syncLocales();
  } else {
    await prepareAssets();
  }
}
