import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type Doc = "termos" | "privacidade" | "openfinance" | "ia";
type Section = { h: string; p: string[] };

const DOCS: Record<Doc, { title: string; intro: string; sections: Section[] }> = {
  termos: {
    title: "Termos de uso",
    intro: "Versão preliminar, atualizada em 21/12/2026. Ao usar o Kallan Finance você concorda com as regras abaixo.",
    sections: [
      { h: "O que é o Kallan", p: ["Um aplicativo de organização financeira pessoal. Ele reúne e mostra seus dados (contas, cartões, investimentos, movimentações e metas) para você se planejar melhor."] },
      { h: "O que o Kallan não é", p: ["O Kallan não é banco, corretora, consultoria de investimentos nem assessoria jurídica ou tributária. Nenhum conteúdo do app é recomendação de compra, venda ou contratação de produto financeiro."] },
      { h: "Quem pode usar", p: ["O Kallan é destinado a maiores de 18 anos. Ao criar a conta você declara ter capacidade legal para aceitar estes termos."] },
      { h: "Sua conta", p: ["Você é responsável por manter sua senha em sigilo e por usar dados verdadeiros. Avise-nos se suspeitar de acesso indevido. Podemos suspender contas com uso abusivo ou fraudulento."] },
      { h: "Precisão dos números", p: ["Os valores vêm do que você cadastra e do que as instituições informam via Open Finance. Podem haver atrasos, diferenças de arredondamento ou dados incompletos. Confira sempre no app ou site oficial do seu banco antes de decisões importantes."] },
      { h: "Kallan Intelligence (IA)", p: ["As respostas são geradas por inteligência artificial a partir dos seus números. A IA pode errar e não substitui um profissional."] },
      { h: "Planos", p: ["O Kallan tem três planos: Free (R$ 0, 5 respostas de IA por mês), Start (R$ 49,90 por mês, 30 respostas e análises de gastos, categorias, variações, recomendações e evolução das metas) e Pro (R$ 99,90 por mês, 100 respostas e diagnóstico completo, plano de ação, projeções, simulações, padrões e relatório avançado). Todas as contas começam no Free. A assinatura é mensal e renova sozinha até você cancelar. O pagamento (Pix, boleto ou cartão) é feito na página segura do Asaas, e você só passa a ter um plano pago após a confirmação do pagamento. Você declara que o CPF ou CNPJ informado na contratação é seu (ou da empresa que representa); ele fica vinculado à conta e não pode ser trocado, e o uso de documento de terceiros pode levar à suspensão da conta e ao cancelamento da cobrança. Ao cancelar, você mantém o acesso até o fim do período já pago e nada mais é cobrado. Em até 7 dias após o pagamento você pode pedir o reembolso no próprio app (direito de arrependimento, art. 49 do Código de Defesa do Consumidor): o valor volta pela mesma forma de pagamento e o plano retorna ao Free. Se o pagamento atrasar ou for estornado, o plano volta ao Free. Nos aplicativos baixados em lojas (como a Google Play), a cobrança e o cancelamento serão feitos pelo sistema de pagamentos da própria loja, conforme as regras dela.", "O Open Finance é oferecido em todos os planos. Na fase de testes, o número de instituições conectadas ao mesmo tempo pode ser limitado, e avisaremos no app quando isso mudar."] },
      { h: "Agentes, desejos, projetos e integrações", p: ["Os agentes (Kallan, Analista, Planejador e Estrategista) mudam só o estilo das respostas da IA; os números continuam sendo os seus. Desejos e projetos são anotações de planejamento feitas por você, sem garantia de resultado. As integrações com outros aplicativos (WhatsApp, Gmail, Google Calendar, Google Docs, Canva e Evernote) ainda não estão disponíveis; quando forem lançadas, só funcionarão com a sua autorização."] },
      { h: "Limite de respostas de IA", p: ["Cada plano tem um número de respostas de IA por mês. Conta apenas a resposta entregue com sucesso: erros e a consulta ao histórico não consomem. O limite do Free renova no dia 1º de cada mês (horário de Brasília); o dos planos pagos renova junto com o período de cobrança. Respostas não usadas não acumulam para o ciclo seguinte."] },
      { h: "Análises dos planos", p: ["As análises de Start e Pro (comparações, projeções, simulações e planos de ação) são estimativas calculadas a partir dos seus próprios registros. Não são promessa de resultado nem recomendação de investimento."] },
      { h: "Encerramento", p: ["Você pode apagar sua conta e seus dados a qualquer momento em Perfil. Estes termos podem mudar; avisaremos no app sobre mudanças relevantes."] },
    ],
  },
  privacidade: {
    title: "Política de privacidade",
    intro: "Versão preliminar, atualizada em 21/12/2026, conforme a LGPD (Lei 13.709/2018).",
    sections: [
      { h: "Quais dados usamos", p: ["Dados de cadastro (nome, e-mail), dados financeiros que você informa e dados que você autoriza receber das suas instituições via Open Finance (contas, saldos, cartões, investimentos e transações). Também guardamos o seu plano, a contagem mensal de respostas de IA usadas (para aplicar os limites do plano) e o histórico das suas conversas com a Kallan IA, que você pode consultar no app."] },
      { h: "Para que usamos", p: ["Somente para mostrar seu painel, gerar alertas e resumos e responder suas perguntas no Kallan Intelligence. Não vendemos seus dados e não os usamos para publicidade de terceiros."] },
      { h: "Com quem compartilhamos", p: ["Com provedores que operam o serviço: o provedor Open Finance (para ler seus dados com sua autorização), a hospedagem e banco de dados, o provedor de IA (que recebe apenas um resumo dos seus números e o histórico recente da conversa para responder suas perguntas) e, o Asaas, provedor de pagamento das assinaturas (que recebe seu nome, e-mail e o CPF ou CNPJ que você informar ao assinar), e, quando existir, a loja de aplicativos. O Kallan não guarda número de cartão. Guardamos o CPF ou CNPJ informado no pagamento, vinculado à sua conta, apenas para emitir a cobrança, evitar fraude e cumprir obrigações legais; os dados do cartão ficam com o provedor de pagamento (ou com a loja)."] },
      { h: "Por quanto tempo guardamos", p: ["Enquanto sua conta existir. Ao excluir a conta, seus dados e conversas são removidos do Kallan. O provedor Open Finance e os demais provedores seguem as próprias regras de retenção, e o consentimento bancário é encerrado junto com a conta. Registros mínimos de cobrança (sem dados pessoais além de identificadores) podem ser mantidos quando a lei exigir."] },
      { h: "Login com Google ou Apple", p: ["Se você entrar com Google ou Apple, recebemos do provedor apenas o necessário para criar a conta (nome e e-mail, que a Apple pode ocultar). Não recebemos a senha da sua conta Google ou Apple."] },
      { h: "Agentes, desejos e projetos", p: ["O agente escolhido, seus desejos (nome, valor, prioridade, prazo) e seus projetos (nome, valor, prazo e etapas) ficam salvos na sua conta, visíveis apenas para você. Para a IA responder com contexto, um resumo desses itens (títulos, valores e prazos) é enviado ao provedor de IA junto com o resumo dos seus números. Esses dados entram na cópia que você pode baixar e são apagados com a conta."] },
      { h: "Voz e armazenamento no aparelho", p: ["A voz de apresentação dos agentes usa a síntese de voz do próprio aparelho; nenhum áudio seu é gravado ou enviado. Guardamos no aparelho apenas preferências simples, como ligar ou desligar essa voz e o tema."] },
      { h: "Outros aplicativos", p: ["Nenhum aplicativo além do Open Finance está conectado hoje. Antes de qualquer nova conexão (por exemplo WhatsApp ou Gmail) pediremos o seu consentimento específico e atualizaremos esta política."] },
      { h: "Crianças e adolescentes", p: ["O Kallan não é destinado a menores de 18 anos e não coleta dados de menores de propósito."] },
      { h: "Seus direitos", p: ["Você pode acessar, baixar uma cópia, corrigir e apagar seus dados, e revogar consentimentos, em Perfil. A exclusão da conta remove seus dados do Kallan."] },
      { h: "Segurança", p: ["Conexão criptografada, acesso restrito por usuário no banco de dados e limites contra abuso. O Kallan nunca pede nem guarda a senha do seu banco. O nome completo e o CPF são pedidos uma única vez, ao criar a conta (ou, em contas antigas e em entradas com Google ou Apple, ao conectar uma instituição ou assinar um plano), e ficam vinculados à sua conta. Usamos esse número só para iniciar a conexão com a instituição, emitir cobranças e evitar fraude; ele aparece mascarado na tela e não pode ser trocado pelo app."] },
    ],
  },
  openfinance: {
    title: "Consentimento Open Finance",
    intro: "Como funciona a conexão com a sua instituição.",
    sections: [
      { h: "O que você autoriza", p: ["Leitura (somente leitura) de dados de contas pessoa física, cartões, investimentos e transações da instituição escolhida. O Kallan não movimenta dinheiro nem faz pagamentos."] },
      { h: "Onde você autoriza", p: ["No canal oficial da própria instituição. Sua senha bancária nunca passa pelo Kallan."] },
      { h: "Atualização dos dados", p: ["Depois de conectado, o Kallan atualiza seus dados automaticamente (ao abrir o app e periodicamente), sempre só lendo o que já foi autorizado. Nenhuma nova autorização é criada sem você."] },
      { h: "Prazo e revogação", p: ["O consentimento tem prazo definido pela instituição. Você pode desconectar quando quiser na tela de conexões, e também revogar no app ou site do seu banco."] },
    ],
  },
  ia: {
    title: "Sobre a Kallan IA",
    intro: "O que ela faz e quais são os limites.",
    sections: [
      { h: "Como responde", p: ["Usa apenas os números do seu app, calculados pelo sistema. Se faltar dado, ela avisa."] },
      { h: "Quantas respostas", p: ["Free: 5 por mês. Start: 30. Pro: 100. Só conta resposta entregue com sucesso; erro e histórico não consomem. Quando acabam, o app responde apenas com os números calculados, sem IA, até o próximo ciclo."] },
      { h: "Limites", p: ["Pode errar ou interpretar mal. Não dá recomendação de investimento nem aconselhamento jurídico/tributário. Em decisões grandes, fale com um profissional."] },
      { h: "Histórico", p: ["Suas perguntas e as respostas ficam salvas na sua conta para você retomar a conversa, e são apagadas com a conta."] },
      { h: "Agentes", p: ["Você escolhe o estilo da resposta (Kallan, Analista, Planejador ou Estrategista) no menu do chat. O modelo e as regras são os mesmos; muda só o jeito de falar. Todos os agentes consideram, quando ajuda, seus desejos e projetos abertos."] },
      { h: "Memória da Kallan", p: ["Para responder cada vez mais do seu jeito, a Kallan IA guarda um pequeno perfil seu: até 12 frases curtas sobre objetivos e preferências que você mesmo conta nas conversas e os assuntos que você mais pergunta. Ele não inclui senhas, documentos, contas, contatos nem dados de saúde, religião, política ou vida íntima. Fica ligado à sua conta, só você acessa, e é enviado ao provedor de IA junto com a sua pergunta para personalizar a resposta. Em Menu > Memória da Kallan você vê tudo, apaga itens, desliga o aprendizado ou apaga tudo. Excluir a conta apaga a memória."] },
      { h: "Pesquisa na internet", p: ["Quando você pede preços, ofertas, hotéis, passagens ou cotações, a Kallan IA pesquisa na internet. Nesse caso só o texto da sua pergunta vai para o buscador; saldos, movimentações e demais dados financeiros não saem do Kallan. O cruzamento com o seu orçamento (quanto sobra por mês, se cabe à vista ou parcelado) é calculado por nós, depois que a pesquisa volta. Os valores mostram a fonte e podem mudar: confira no site antes de pagar. A Kallan IA não reserva nem compra nada por você."] },
      { h: "Privacidade", p: ["Cada pergunta envia ao provedor de IA um resumo dos seus números e o histórico recente da conversa. Use “ocultar valores” para que ela fale só em proporções."] },
    ],
  },
};

/** Inline link that opens the document in a sheet. Content is a preliminary draft: have it reviewed by a lawyer before launch. */
export function LegalLink({ doc, children, className }: { doc: Doc; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className ?? "underline underline-offset-2"} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && <LegalSheet doc={doc} onClose={() => setOpen(false)} />}
    </>
  );
}

function LegalSheet({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const d = DOCS[doc];
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[10001] flex items-end justify-center bg-black/70 sm:items-center" onClick={onClose} role="presentation">
      <div role="dialog" aria-modal="true" aria-label={d.title} onClick={(e) => e.stopPropagation()} className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl border border-border bg-background text-foreground sm:rounded-3xl">
        <div className="flex items-start justify-between gap-4 p-5 pb-3">
          <div>
            <h2 className="text-lg font-semibold">{d.title}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{d.intro}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="grid size-9 shrink-0 place-items-center rounded-full border border-border">
            <X className="size-4" />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain px-5 pb-6 text-sm leading-relaxed text-muted-foreground" style={{ touchAction: "pan-y" }}>
          {d.sections.map((s) => (
            <section key={s.h}>
              <h3 className="mb-1 font-semibold text-foreground">{s.h}</h3>
              {s.p.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
