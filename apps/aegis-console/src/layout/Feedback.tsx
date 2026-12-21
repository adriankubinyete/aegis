// "Feedback" at the foot of the menu: one message, sent by the IdP to FEEDBACK_WEBHOOK_URL.
import { MessageSquareIcon } from "lucide-react";
import { useState } from "react";
import { notify } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { client, unwrap } from "../api";
import { FormDialog } from "../ui";

/** the API's limit (POST /me/feedback) */
export const FEEDBACK_MAX = 2000;

export function Feedback() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
      >
        <MessageSquareIcon aria-hidden className="size-3.5" />
        Feedback
      </button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Enviar feedback"
        description="Conte o que deu errado ou o que poderia ser melhor."
        submitLabel="Enviar"
        submit={() => unwrap(client.POST("/me/feedback", { body: { message: text, page: location.pathname.slice(0, 300) } }))}
        onDone={() => (setText(""), notify("success", "Obrigado, recebemos seu feedback."))}
      >
        <label htmlFor="feedback-text" className="sr-only">
          Mensagem
        </label>
        <Textarea
          id="feedback-text"
          required
          rows={6}
          maxLength={FEEDBACK_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escreva aqui..."
        />
      </FormDialog>
    </>
  );
}
