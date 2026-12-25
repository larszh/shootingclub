/**
 * Alle Wörterbücher (nur Server, Tests und Skripte). Nicht direkt importieren, sondern über
 * "#i18n-dicts": im Browser steht dort dicts.browser.ts.
 */
import de from "./de";
import fr from "./fr";
import it from "./it";
import en from "./en";
import * as extraPlatform from "./extra/platform";
import * as extraMembers from "./extra/members";
import * as extraOps from "./extra/ops";
import * as extraShell from "./extra/shell";
import * as extraMoney from "./extra/money";
import * as extraShooting from "./extra/shooting";
import * as extraBookings from "./extra/bookings";
import * as extraAdmin1 from "./extra/admin1";
import * as extraAdmin2 from "./extra/admin2";
import * as extraAiHelp from "./extra/aihelp";
import * as extraAiContent from "./extra/aicontent";
import * as extraAiCoach from "./extra/aicoach";
import * as extraMisc from "./extra/misc";
import * as extraExchange from "./extra/exchange";
import * as extraClub from "./extra/club";
import * as extraInvoicePdf from "./extra/invoice-pdf";

import { mergeDicts, pickExtra, type DictTable } from "./merge";

export const DICTS: DictTable = mergeDicts(
  { de, fr, it, en },
  [
    pickExtra(extraPlatform), pickExtra(extraMembers), pickExtra(extraOps),
    pickExtra(extraShell), pickExtra(extraMoney), pickExtra(extraShooting), pickExtra(extraBookings),
    pickExtra(extraAdmin1), pickExtra(extraAdmin2), pickExtra(extraAiHelp), pickExtra(extraAiContent),
    pickExtra(extraAiCoach), pickExtra(extraMisc), pickExtra(extraExchange), pickExtra(extraInvoicePdf),
    pickExtra(extraClub),
  ],
);
