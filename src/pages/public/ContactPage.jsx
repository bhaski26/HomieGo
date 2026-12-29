import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Mail } from "lucide-react";
import { api } from "../../services/api";
import { useToast } from "../../context/ToastContext";

const schema = z.object({
  name: z.string().min(2, "Please enter your name"),
  email: z.string().email("Please enter a valid email"),
  subject: z.string().min(3, "Please enter a subject"),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

export default function ContactPage() {
  const { error } = useToast();
  const [submitted, setSubmitted] = useState(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (values) => {
    try {
      const res = await api.safety.contact(values);
      setSubmitted(res);
      reset();
    } catch (err) {
      error(err.message);
    }
  };

  return (
    <div className="container" style={{ padding: "48px 20px", maxWidth: 680 }}>
      <span className="eyebrow">Contact HomieGo</span>
      <h1 style={{ margin: "8px 0 10px" }}>Get in touch with us</h1>
      <p className="text-secondary" style={{ marginBottom: 24 }}>
        Questions, feedback, or safety concerns? Submit the form below—messages are persisted in our
        backend and routed to the configured support email backend.
      </p>

      {submitted ? (
        <div className="card form-stack" style={{ padding: 28 }}>
          <div className="flex-row" style={{ color: "var(--success)" }}>
            <CheckCircle2 size={22} />
            <strong>Message received (Reference #{submitted.id.slice(0, 8)})</strong>
          </div>
          <p className="text-sm text-secondary" style={{ margin: 0 }}>
            {submitted.message} (Configured mail backend: <code>{submitted.email_backend}</code>).
          </p>
          <div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSubmitted(null)}>
              Send another message
            </button>
          </div>
        </div>
      ) : (
        <form className="card form-stack" style={{ padding: 28 }} onSubmit={handleSubmit(onSubmit)}>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="c-name">Your name</label>
              <input id="c-name" className="input" {...register("name")} placeholder="Priya Sharma" />
              {errors.name && <span className="field-error">{errors.name.message}</span>}
            </div>
            <div className="field">
              <label htmlFor="c-email">Email address</label>
              <input id="c-email" type="email" className="input" {...register("email")} placeholder="priya@example.com" />
              {errors.email && <span className="field-error">{errors.email.message}</span>}
            </div>
          </div>
          <div className="field">
            <label htmlFor="c-subject">Subject</label>
            <input id="c-subject" className="input" {...register("subject")} placeholder="Question about HomieGo" />
            {errors.subject && <span className="field-error">{errors.subject.message}</span>}
          </div>
          <div className="field">
            <label htmlFor="c-message">Message</label>
            <textarea id="c-message" className="textarea" {...register("message")} placeholder="How can we help?" />
            {errors.message && <span className="field-error">{errors.message.message}</span>}
          </div>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            <Mail size={16} /> {isSubmitting ? "Sending..." : "Send message"}
          </button>
        </form>
      )}
    </div>
  );
}
