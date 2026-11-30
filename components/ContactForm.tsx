import React, { useRef, useEffect, useState } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Send, CheckCircle, AlertCircle } from 'lucide-react';
import { company } from '../data/companyPages';
import { getAttribution } from '../utils/attribution';
import { pushDataLayerEvent } from '../utils/dataLayer';
import posthog from '../lib/posthog';
import { Sentry } from '../lib/sentry';
import { contactClient, formErrorMessage, isConfigError, LEAD_LIMITS, newEventId, sendForm } from '../lib/forms';
import { useTurnstile } from '../lib/useTurnstile';

gsap.registerPlugin(ScrollTrigger);

interface ContactFormProps {
  /** Mostra l'intestazione "Iniziamo a Crescere" sopra il form (default true). */
  showHeader?: boolean;
  /** Contesto opzionale mostrato nel form e inviato al webhook. */
  subject?: string;
  /** Testi opzionali per contestualizzare l'intestazione su una pagina servizio. */
  headerTitle?: string;
  headerDescription?: string;
  /** `light`: variante su fondo chiaro (home). Default `dark`. */
  tone?: 'dark' | 'light';
}

// Classi per tono: ogni colore della variante chiara/scura sta qui.
const tones = {
  light: {
    section: 'bg-white text-[#0a0a0a]',
    form: 'bg-[#f7f5fb] border border-black/5',
    input: 'w-full px-4 py-3 bg-white border border-black/10 rounded-xl text-[#0a0a0a] placeholder-gray-400 focus:outline-none focus:border-purple-500 transition-colors',
    label: 'block text-sm font-medium mb-2 text-gray-700',
    subjectBox: 'border-purple-600/20 bg-purple-600/[0.05]',
    subjectLabel: 'text-purple-700',
    subjectValue: 'text-[#0a0a0a]',
    // Messaggi leggibili su fondo chiaro (i -400 su tinta chiara stavano a ~2:1).
    success: 'bg-green-50 border border-green-200 text-green-800',
    error: 'bg-red-50 border border-red-200 text-red-800',
    submit: 'bg-[#0a0a0a] text-white border-0',
    mailLink: 'text-purple-700 hover:text-purple-900 transition-colors',
  },
  dark: {
    section: 'bg-[#050505] text-white',
    form: 'bg-[#0A0A0A] border border-white/10',
    input: 'w-full px-4 py-3 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition-colors',
    label: 'block text-sm font-medium mb-2 text-gray-300',
    subjectBox: 'border-cyan-400/20 bg-cyan-400/[0.06]',
    subjectLabel: 'text-cyan-300',
    subjectValue: 'text-white',
    success: 'bg-green-500/10 border border-green-500/30 text-green-400',
    error: 'bg-red-500/10 border border-red-500/30 text-red-400',
    submit: 'border border-white/20 hover:border-transparent',
    mailLink: 'text-indigo-400 hover:text-indigo-300 transition-colors',
  },
};

/** Classi del form chiaro, riusate dal form di supporto app (AppSupport). */
export const lightFormClasses = tones.light;

const ContactForm: React.FC<ContactFormProps> = ({ showHeader = true, subject, headerTitle, headerDescription, tone = 'dark' }) => {
  const light = tone === 'light';
  const t = tones[tone];
  const inputClass = t.input;
  const labelClass = t.label;
  const sectionRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    message: ''
  });
  // event_id del lead: resta lo stesso nei tentativi dopo un errore (il backend
  // non crea doppioni) e cambia dopo un invio riuscito.
  const eventIdRef = useRef(newEventId());
  const turnstile = useTurnstile('contact', light ? 'light' : 'dark');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  // Messaggio d'errore specifico (campo da correggere, verifica fallita); null = generico.
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Email da `company` (data/companyPages.ts), la stessa di schema e pagine aziendali.
  const { email } = company;

  useEffect(() => {
    if (!sectionRef.current) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ctx = gsap.context(() => {
      if (reduced) return;

      // fromTo + immediateRender:false + once: se lo ScrollTrigger non scatta
      // (misure prese prima che il layout si assestasse) il contenuto resta
      // visibile invece di restare bloccato a opacity 0; una volta acceso non
      // si rispegne più tornando indietro con lo scroll.
      gsap.fromTo(
        sectionRef.current,
        { y: 60, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 1,
          ease: "power3.out",
          immediateRender: false,
          scrollTrigger: {
            trigger: sectionRef.current,
            // "top bottom": lo stato spento viene applicato quando la sezione
            // è ancora fuori schermo, niente lampo visibile → nascosto.
            start: "top bottom",
            once: true
          }
        }
      );
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus('idle');
    setErrorMessage(null);
    let autoReset = true;
    const formContext = subject ? 'service_inquiry' : 'general_inquiry';

    // Un solo event_id per il lead, condiviso tra il backend dei form e il
    // dataLayer: fa quadrare il lead salvato con l'evento GA4 senza mandare
    // dati personali a Google. UTM, click id e cookie GA4 li aggiunge l'helper.
    const eventId = eventIdRef.current;
    const attribution = getAttribution();

    let tokenUsed = false;
    try {
      const token = await turnstile.getToken();
      if (token.status === 'unmounted') return;
      if (token.status !== 'ok') {
        setSubmitStatus('error');
        autoReset = false;
        if (token.status === 'interactive') {
          // La casella di verifica è visibile: basta completarla e reinviare.
          setErrorMessage('Completa la verifica di sicurezza qui sopra e invia di nuovo.');
          posthog.capture('contact_form_submission_failed', { form_context: formContext, failure_type: 'captcha_pending' });
        } else {
          setErrorMessage(`Verifica di sicurezza non riuscita. Riprova tra poco, oppure scrivici a ${email}.`);
          posthog.capture('contact_form_submission_failed', { form_context: formContext, failure_type: 'captcha_unavailable' });
          Sentry.captureMessage('contact_form_turnstile_unavailable', { level: 'warning', tags: { form: 'contact' } });
        }
        return;
      }

      tokenUsed = true;
      const result = await sendForm(
        contactClient,
        { ...formData, subject, source: 'Q4 Studio Website', event_id: eventId },
        token,
      );

      if (result.ok) {
        eventIdRef.current = newEventId();
        setSubmitStatus('success');
        setFormData({ name: '', email: '', phone: '', company: '', message: '' });
        // generate_lead solo per un lead salvato davvero dal backend.
        pushDataLayerEvent('generate_lead', {
          event_id: eventId,
          form_name: subject ? 'contact_form_context' : 'contact_form',
          lead_company: formData.company,
          page_url: window.location.href,
          ...attribution
        });
        posthog.capture('contact_form_submitted', { form_context: formContext, submission_mode: 'q4forms' });
      } else {
        setSubmitStatus('error');
        setErrorMessage(formErrorMessage(result, `Scrivici a ${email}.`, { subject: 'Richiesta' }));
        autoReset = false;
        posthog.capture('contact_form_submission_failed', {
          form_context: formContext,
          failure_type: result.error,
          fields: result.fields ? Object.keys(result.fields).join(',') : undefined,
        });
        if (isConfigError(result)) {
          Sentry.captureMessage('contact_form_submission_failed', {
            level: 'error',
            tags: { form: 'contact', failure_type: result.error },
            extra: { fields: result.fields, event_id: eventId },
          });
        }
      }
    } catch (error) {
      console.error('Form submission error:', error);
      setSubmitStatus('error');
      autoReset = false;
      posthog.capture('contact_form_submission_failed', {
        form_context: formContext,
        failure_type: 'exception',
      });
      Sentry.captureException(error, {
        tags: { form: 'contact', failure_type: 'exception' },
        extra: { event_id: eventId },
      });
    } finally {
      // Il token Turnstile è monouso: dopo un tentativo, riuscito, fallito o
      // interrotto da un'eccezione, ne serve uno nuovo.
      if (tokenUsed) turnstile.reset();
      setIsSubmitting(false);
      // Il successo sparisce dopo 5 secondi; un errore resta finché l'utente non reinvia.
      if (autoReset) setTimeout(() => setSubmitStatus('idle'), 5000);
    }
  };

  return (
    <section id="contatti" ref={sectionRef} className={`${showHeader ? 'py-32' : 'pt-4 pb-32'} scroll-mt-28 px-6 ${t.section}`}>
      <div className="max-w-4xl mx-auto">
        {showHeader && (
          <div className="text-center mb-16">
            <span className="text-indigo-500 text-sm tracking-[0.08em] mb-5 block">CONTATTACI</span>
            <h2 className="text-[clamp(28px,4.5vw,48px)] font-bold leading-[1.15] tracking-[-0.02em] mb-6">
              {headerTitle ?? <>Iniziamo a <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">Crescere</span></>}
            </h2>
            <p className="text-gray-400 text-lg max-w-2xl mx-auto">
              {headerDescription ?? 'Raccontaci la tua sfida. Ti mostreremo come automatizzare la crescita del tuo business B2B.'}
            </p>
          </div>
        )}

        <form ref={formRef} onSubmit={handleSubmit} className={`relative rounded-3xl p-8 md:p-12 ${t.form}`}>
          {/* Background glow */}
          {!light && <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-purple-500/5 rounded-3xl -z-10" />}

          {subject && (
            <div className={`mb-8 rounded-2xl border px-5 py-4 ${t.subjectBox}`}>
              <span className={`block text-[11px] uppercase tracking-[0.08em] ${t.subjectLabel}`}>Richiesta</span>
              <strong className={`mt-1 block text-lg ${t.subjectValue}`}>{subject}</strong>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div>
              <label htmlFor="name" className={labelClass}>
                Nome e Cognome *
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                maxLength={LEAD_LIMITS.name}
                onChange={handleChange}
                required
                className={inputClass}
                placeholder="Mario Rossi"
              />
            </div>

            <div>
              <label htmlFor="email" className={labelClass}>
                Email Aziendale *
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                maxLength={LEAD_LIMITS.email}
                onChange={handleChange}
                required
                className={inputClass}
                placeholder="mario@azienda.it"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div>
              <label htmlFor="phone" className={labelClass}>
                Cellulare *
              </label>
              <input
                type="tel"
                id="phone"
                name="phone"
                value={formData.phone}
                maxLength={LEAD_LIMITS.phone}
                onChange={handleChange}
                required
                className={inputClass}
                placeholder="+39 123 456 7890"
              />
            </div>

            <div>
              <label htmlFor="company" className={labelClass}>
                Azienda *
              </label>
              <input
                type="text"
                id="company"
                name="company"
                value={formData.company}
                maxLength={LEAD_LIMITS.company}
                onChange={handleChange}
                required
                className={inputClass}
                placeholder="Nome dell'azienda"
              />
            </div>
          </div>

          <div className="mb-8">
            <label htmlFor="message" className={labelClass}>
              Messaggio
            </label>
            <textarea
              id="message"
              name="message"
              value={formData.message}
              maxLength={LEAD_LIMITS.message}
              onChange={handleChange}
              rows={5}
              className={`${inputClass} resize-none`}
              placeholder="Raccontaci del tuo business e degli obiettivi di crescita..."
            />
          </div>

          {/* Status Messages */}
          {submitStatus === 'success' && (
            <div role="status" className={`mb-6 p-4 rounded-xl flex items-center gap-3 ${t.success}`}>
              <CheckCircle className="w-5 h-5" />
              <span>Messaggio inviato con successo! Ti contatteremo presto.</span>
            </div>
          )}

          {submitStatus === 'error' && (
            <div role="alert" className={`mb-6 p-4 rounded-xl flex items-center gap-3 ${t.error}`}>
              <AlertCircle className="w-5 h-5" />
              <span>{errorMessage ?? "Errore nell'invio. Riprova o contattaci direttamente via email."}</span>
            </div>
          )}

          {/* Turnstile: di solito invisibile, compare solo se serve una verifica in più. */}
          <div ref={turnstile.containerRef} className="flex justify-center [&:not(:empty)]:mb-6" />

          <div className="flex justify-center">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`relative inline-flex items-center justify-center px-8 py-4 overflow-hidden font-medium transition-colors duration-300 rounded-full group disabled:opacity-50 disabled:cursor-not-allowed ${t.submit}`}
            >
              <span className="absolute inset-0 w-full h-full bg-gradient-to-br from-indigo-600 to-purple-700 opacity-0 group-hover:opacity-100 transition-opacity duration-300 ease-out"></span>
              <span className="relative z-10 flex items-center gap-2">
                {isSubmitting ? (
                  <>
                    <span className="animate-spin">⏳</span>
                    Invio in corso...
                  </>
                ) : (
                  <>
                    Invia Richiesta
                    <Send className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </span>
            </button>
          </div>
        </form>

        <p className="text-center text-sm text-gray-500 mt-8">
          Oppure scrivici direttamente a{' '}
          {email && (
            <a href={`mailto:${email}`} className={t.mailLink}>
              {email}
            </a>
          )}
        </p>
      </div>
    </section>
  );
};

export default ContactForm;
