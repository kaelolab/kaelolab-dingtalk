/**
 * KaeloLab DingTalk 配置向导适配器
 */

import type { OpenClawConfig } from "openclaw/plugin-sdk";
import type {
  ChannelSetupWizardAdapter,
  ChannelSetupDmPolicy,
  DmPolicy,
} from "openclaw/plugin-sdk/setup";
import {
  addWildcardAllowFrom,
  DEFAULT_ACCOUNT_ID,
  formatDocsLink,
  hasConfiguredSecretInput,
} from "./sdk/helpers.ts";
import { promptSingleChannelSecretInput } from "openclaw/plugin-sdk/setup";
import { resolveKaeloDingtalkAccount, resolveKaeloDingtalkCredentials } from "./config/accounts.ts";
import { probeKaeloDingtalk } from "./probe.ts";
import type { KaeloDingtalkConfig } from "./types/index.ts";

const channel = "kaelolab-dingtalk" as const;

function normalizeString(value: unknown): string | undefined {
  if (typeof value === "number") {
    return String(value);
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

function setKaeloDingtalkDmPolicy(cfg: OpenClawConfig, dmPolicy: DmPolicy): OpenClawConfig {
  const allowFrom =
    dmPolicy === "open"
      ? addWildcardAllowFrom(cfg.channels?.["kaelolab-dingtalk"]?.allowFrom)?.map((entry) => String(entry))
      : undefined;
  return {
    ...cfg,
    channels: {
      ...cfg.channels,
      "kaelolab-dingtalk": {
        ...cfg.channels?.["kaelolab-dingtalk"],
        dmPolicy,
        ...(allowFrom ? { allowFrom } : {}),
      },
    },
  };
}

function setKaeloDingtalkAllowFrom(cfg: OpenClawConfig, allowFrom: string[]): OpenClawConfig {
  return {
    ...cfg,
    channels: {
      ...cfg.channels,
      "kaelolab-dingtalk": {
        ...cfg.channels?.["kaelolab-dingtalk"],
        allowFrom,
      },
    },
  };
}

function parseAllowFromInput(raw: string): string[] {
  return raw
    .split(/[\n,;]+/g)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

async function promptKaeloDingtalkAllowFrom(params: {
  cfg: OpenClawConfig;
  prompter: any;
}): Promise<OpenClawConfig> {
  const existing = params.cfg.channels?.["kaelolab-dingtalk"]?.allowFrom ?? [];
  await params.prompter.note(
    [
      "Allowlist DingTalk DMs by user ID.",
      "You can find user ID in DingTalk admin console or via API.",
      "Examples:",
      "- user123456",
      "- user789012",
    ].join("\n"),
    "KaeloLab DingTalk allowlist",
  );

  while (true) {
    const entry = await params.prompter.text({
      message: "KaeloLab DingTalk allowFrom (user IDs)",
      placeholder: "user123456, user789012",
      initialValue: existing[0] ? String(existing[0]) : undefined,
      validate: (value: any) => (String(value ?? "").trim() ? undefined : "Required"),
    });
    const parts = parseAllowFromInput(String(entry));
    if (parts.length === 0) {
      await params.prompter.note("Enter at least one user.", "KaeloLab DingTalk allowlist");
      continue;
    }

    const unique = [
      ...new Set([
        ...existing.map((v: string | number) => String(v).trim()).filter(Boolean),
        ...parts,
      ]),
    ];
    return setKaeloDingtalkAllowFrom(params.cfg, unique);
  }
}

async function noteKaeloDingtalkCredentialHelp(prompter: any): Promise<void> {
  await prompter.note(
    [
      "1) Go to DingTalk Open Platform (open-dev.dingtalk.com)",
      "2) Create an enterprise internal app",
      "3) Get Client ID and Client Secret from Credentials page",
      "4) Enable required permissions: im:message, im:chat",
      "5) Publish the app or add it to a test group",
      "Tip: you can also set KAELO_DINGTALK_CLIENT_ID / KAELO_DINGTALK_CLIENT_SECRET env vars.",
      `Docs: ${formatDocsLink("/channels/kaelolab-dingtalk", "kaelolab-dingtalk")}`,
    ].join("\n"),
    "KaeloLab DingTalk credentials",
  );
}

async function promptKaeloDingtalkClientId(params: {
  prompter: any;
  initialValue?: string;
}): Promise<string> {
  const clientId = String(
    await params.prompter.text({
      message: "Enter KaeloLab DingTalk Client ID",
      initialValue: params.initialValue,
      validate: (value: any) => (value?.trim() ? undefined : "Required"),
    }),
  ).trim();
  return clientId;
}

function setKaeloDingtalkGroupPolicy(
  cfg: OpenClawConfig,
  groupPolicy: "open" | "allowlist" | "disabled",
): OpenClawConfig {
  return {
    ...cfg,
    channels: {
      ...cfg.channels,
      "kaelolab-dingtalk": {
        ...cfg.channels?.["kaelolab-dingtalk"],
        enabled: true,
        groupPolicy,
      },
    },
  };
}

function setKaeloDingtalkGroupAllowFrom(cfg: OpenClawConfig, groupAllowFrom: string[]): OpenClawConfig {
  return {
    ...cfg,
    channels: {
      ...cfg.channels,
      "kaelolab-dingtalk": {
        ...cfg.channels?.["kaelolab-dingtalk"],
        groupAllowFrom,
      },
    },
  };
}

const dmPolicy: ChannelSetupDmPolicy = {
  label: "KaeloLab DingTalk",
  channel,
  policyKey: "channels.kaelolab-dingtalk.dmPolicy",
  allowFromKey: "channels.kaelolab-dingtalk.allowFrom",
  getCurrent: (cfg) => (cfg.channels?.["kaelolab-dingtalk"] as KaeloDingtalkConfig | undefined)?.dmPolicy ?? "open",
  setPolicy: (cfg, policy) => setKaeloDingtalkDmPolicy(cfg, policy),
  promptAllowFrom: promptKaeloDingtalkAllowFrom,
};

export const kaeloOnboardingAdapter: ChannelSetupWizardAdapter = {
  channel,
  getStatus: async ({ cfg }) => {
    const defaultAccount = resolveKaeloDingtalkAccount({ cfg });
    const configured = defaultAccount.configured;

    let probeResult = null;
    if (configured && defaultAccount.clientId && defaultAccount.clientSecret) {
      try {
        probeResult = await probeKaeloDingtalk({
          clientId: defaultAccount.clientId,
          clientSecret: defaultAccount.clientSecret,
        });
      } catch {
        // Ignore probe errors
      }
    }

    const statusLines: string[] = [];
    if (!configured) {
      statusLines.push("KaeloLab DingTalk: needs app credentials");
    } else if (probeResult?.ok) {
      statusLines.push(
        `KaeloLab DingTalk: connected as ${probeResult.botName ?? "bot"}`,
      );
    } else {
      statusLines.push("KaeloLab DingTalk: configured (connection not verified)");
    }

    return {
      channel,
      configured,
      statusLines,
      selectionHint: configured ? "configured" : "needs app creds",
      quickstartScore: configured ? 2 : 0,
    };
  },

  configure: async ({ cfg, prompter }) => {
    const dingtalkCfg = cfg.channels?.["kaelolab-dingtalk"] as KaeloDingtalkConfig | undefined;
    const resolved = resolveKaeloDingtalkCredentials(dingtalkCfg, {
      allowUnresolvedSecretRef: true,
    });
    const hasConfigSecret = hasConfiguredSecretInput(dingtalkCfg?.clientSecret);
    const hasConfigCreds = Boolean(
      typeof dingtalkCfg?.clientId === "string" && dingtalkCfg.clientId.trim() && hasConfigSecret,
    );
    let canUseEnv = Boolean(
      !hasConfigCreds && process.env.KAELO_DINGTALK_CLIENT_ID?.trim() && process.env.KAELO_DINGTALK_CLIENT_SECRET?.trim(),
    );

    let next = cfg;
    let clientId: string | null = null;
    let clientSecret: any = null;
    let clientSecretProbeValue: string | null = null;

    if (!resolved) {
      await noteKaeloDingtalkCredentialHelp(prompter);
    }

    if (canUseEnv) {
      const useEnv = await prompter.confirm({
        message: "KAELO_DINGTALK_CLIENT_ID + KAELO_DINGTALK_CLIENT_SECRET detected. Use env vars?",
        initialValue: true,
      });

      if (useEnv) {
        next = {
          ...next,
          channels: {
            ...next.channels,
            "kaelolab-dingtalk": { ...next.channels?.["kaelolab-dingtalk"], enabled: true },
          },
        };
      } else {
        canUseEnv = false;
      }
    }

    if (!canUseEnv) {
      if (resolved && hasConfigSecret) {
        const keepExisting = await prompter.confirm({
          message: "KaeloLab DingTalk credentials already configured. Keep them?",
          initialValue: true,
        });

        if (!keepExisting) {
          clientId = await promptKaeloDingtalkClientId({
            prompter,
            initialValue:
              normalizeString(dingtalkCfg?.clientId) ?? normalizeString(process.env.KAELO_DINGTALK_CLIENT_ID),
          });

          const clientSecretResult = await promptSingleChannelSecretInput({
            cfg: next,
            prompter,
            providerHint: "kaelolab-dingtalk",
            credentialLabel: "Client Secret",
            accountConfigured: false,
            canUseEnv: false,
            hasConfigToken: false,
            envPrompt: "",
            keepPrompt: "",
            inputPrompt: "Enter KaeloLab DingTalk Client Secret",
            preferredEnvVar: "KAELO_DINGTALK_CLIENT_SECRET",
          });

          if (clientSecretResult.action === "set") {
            clientSecret = clientSecretResult.value;
            clientSecretProbeValue = clientSecretResult.resolvedValue;
          }
        }
      } else {
        clientId = await promptKaeloDingtalkClientId({
          prompter,
          initialValue:
            normalizeString(dingtalkCfg?.clientId) ?? normalizeString(process.env.KAELO_DINGTALK_CLIENT_ID),
        });

        const clientSecretResult = await promptSingleChannelSecretInput({
          cfg: next,
          prompter,
          providerHint: "kaelolab-dingtalk",
          credentialLabel: "Client Secret",
          accountConfigured: false,
          canUseEnv: false,
          hasConfigToken: false,
          envPrompt: "",
          keepPrompt: "",
          inputPrompt: "Enter KaeloLab DingTalk Client Secret",
          preferredEnvVar: "KAELO_DINGTALK_CLIENT_SECRET",
        });

        if (clientSecretResult.action === "set") {
          clientSecret = clientSecretResult.value;
          clientSecretProbeValue = clientSecretResult.resolvedValue;
        }
      }
    }

    if (clientId && clientSecret) {
      next = {
        ...next,
        channels: {
          ...next.channels,
          "kaelolab-dingtalk": {
            ...next.channels?.["kaelolab-dingtalk"],
            enabled: true,
            clientId,
            clientSecret,
          },
        },
      };

      try {
        const probe = await probeKaeloDingtalk({
          clientId,
          clientSecret: clientSecretProbeValue ?? undefined,
        });
        if (probe.ok) {
          await prompter.note(
            `Connected as ${probe.botName ?? "bot"}`,
            "KaeloLab DingTalk connection test",
          );
        } else {
          await prompter.note(
            `Connection failed: ${probe.error ?? "unknown error"}`,
            "KaeloLab DingTalk connection test",
          );
        }
      } catch (err) {
        await prompter.note(`Connection test failed: ${String(err)}`, "KaeloLab DingTalk connection test");
      }
    }

    const groupPolicy = await prompter.select({
      message: "Group chat policy",
      options: [
        { value: "allowlist", label: "Allowlist - only respond in specific groups" },
        { value: "open", label: "Open - respond in all groups (requires mention)" },
        { value: "disabled", label: "Disabled - don't respond in groups" },
      ],
      initialValue: (next.channels?.["kaelolab-dingtalk"] as KaeloDingtalkConfig | undefined)?.groupPolicy ?? "open",
    });
    if (groupPolicy) {
      next = setKaeloDingtalkGroupPolicy(next, groupPolicy as "open" | "allowlist" | "disabled");
    }

    if (groupPolicy === "allowlist") {
      const existing = (next.channels?.["kaelolab-dingtalk"] as KaeloDingtalkConfig | undefined)?.groupAllowFrom ?? [];
      const entry = await prompter.text({
        message: "Group chat allowlist (conversation IDs)",
        placeholder: "cidxxxx, cidyyyy",
        initialValue: existing.length > 0 ? existing.map(String).join(", ") : undefined,
      });
      if (entry) {
        const parts = parseAllowFromInput(String(entry));
        if (parts.length > 0) {
          next = setKaeloDingtalkGroupAllowFrom(next, parts);
        }
      }
    }

    return { cfg: next, accountId: DEFAULT_ACCOUNT_ID };
  },

  dmPolicy,

  disable: (cfg) => ({
    ...cfg,
    channels: {
      ...cfg.channels,
      "kaelolab-dingtalk": { ...cfg.channels?.["kaelolab-dingtalk"], enabled: false },
    },
  }),
};

