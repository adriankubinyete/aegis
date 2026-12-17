import { createContext, useContext } from "react";

/** Can the server send email (SMTP_HOST)? Without it, links are copied and handed over. */
export const MailContext = createContext(false);
export const useMail = () => useContext(MailContext);
export const NO_MAIL = "O servidor não tem SMTP configurado.";
