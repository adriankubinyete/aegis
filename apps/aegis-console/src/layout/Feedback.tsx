// "Feedback" at the foot of the menu: one message, sent by the IdP to FEEDBACK_WEBHOOK_URL.
import { MessageSquareHeartIcon } from "lucide-react";
import { useState } from "react";
import { notify } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { Tip } from "@/components/ui/tooltip";
import { client, unwrap } from "../api";
import { FormDialog } from "../ui";

/** the API's limit (POST /me/feedback) */
export const FEEDBACK_MAX = 2000;

export function Feedback() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  return (
    <>
      <Tip text="Enviar feedback" side="top">
        <button
          type="button"
          aria-label="Enviar feedback"
          onClick={() => setOpen(true)}
          className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
        >
          <MessageSquareHeartIcon aria-hidden className="size-4" />
        </button>
      </Tip>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        icon={<MessageSquareHeartIcon />}
        title="Enviar feedback"
        subtitle="Conte o que deu errado ou o que poderia ser melhor."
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
