import { prisma } from '../db';
import { mailerFromEnv } from '../mailer';
import { alertConfigFromEnv } from '../moderation/alert';
import { createGuard, Guard } from './guard';
import { createPrismaSettingsStore } from './prismaStore';

let instance: Guard | undefined;

/** Built on first use, so the environment is loaded by then. Alerts go to REPORT_ALERT_EMAIL, else the sender address. */
export function guard(): Guard {
    return (instance ??= (() => {
        const mailer = mailerFromEnv();
        const config = alertConfigFromEnv();
        return createGuard({
            store: createPrismaSettingsStore(prisma),
            notify: config.to
                ? async (subject, text) => {
                      const link = config.baseUrl ? `\n\nAdministration : ${config.baseUrl.replace(/\/$/, '')}/admin/` : '';
                      await mailer.send(config.to!, subject, text + link);
                  }
                : null,
        });
    })());
}
