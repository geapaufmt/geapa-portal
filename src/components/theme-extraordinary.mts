type Escape = (value: string) => string;
export function revocationForm(id:string, escape:Escape):string {
  return '<form class="readonly-form" data-theme-extraordinary-form><input type="hidden" name="idApresentacao" value="'+escape(id)+'"><p>Encerrar a autorização pendente deste apresentador?</p><button type="submit">Confirmar revogação</button></form>';
}
export function registrationFields(mode:string, realized:boolean):string {
  if(mode!=='regularizar')return '';
  return '<input type="hidden" name="regularizacao" value="regularizar"><p>'+(realized?'O complemento será registrado com a data de hoje e preservará o tema aprovado.':'O tema ficará aguardando revisão humana.')+'</p>';
}
type Sections={tema:boolean;material:boolean;foto:boolean};
type Status={tema:string;material:string;foto:string};
function statusRotulo(raw:string):string {
  const key=String(raw||'').trim().toUpperCase();
  const labels:Record<string,string>={PENDENTE:'Pendência documental',NAO_RECONSTRUIDO:'Não reconstruído no histórico',OPCIONAL:'Opcional neste ciclo',NAO_SE_APLICA:'Não obrigatório neste ciclo',APROVADO:'Aprovado',CONFERIDO:'Conferido documentalmente',RECEBIDO:'Recebido',REENVIADO:'Reenviado',DISPENSADO:'Dispensado',REGISTRO_DOCUMENTAL:'Registrado documentalmente',REFERENCIA_HISTORICA:'Referência histórica',AJUSTE_SOLICITADO:'Ajuste solicitado',ENVIADO:'Enviado',COMPLEMENTAR:'Informação complementar'};
  return labels[key]||(raw||'Pendente');
}
export const RECEIPT_CHANNELS=['WhatsApp','E-mail','Entrega presencial','Google Drive institucional','Acervo histórico do GEAPA','Outro','Procedência não identificada no histórico'] as const;
export function administrativeForm(id:string, speaker:string, sections:Sections, status:Status, themeFields:string, realized:boolean, escape:Escape):string {
  const options=([['tema','Tema e eixos'],['material','Arquivo principal'],['foto','Foto']] as const)
    .map(([key,label])=>'<option value="'+key+'" '+(sections[key]?'':'disabled')+'>'+label+' — '+escape(statusRotulo(status[key]||'PENDENTE'))+(sections[key]?'':' (indisponível)')+'</option>').join('');
  const channelOptions=RECEIPT_CHANNELS.map(c=>'<option value="'+escape(c)+'">'+escape(c)+'</option>').join('');
  return '<form class="readonly-form" data-administrative-registration><input type="hidden" name="idApresentacao" value="'+escape(id)+'">'+
    '<p>Apresentador: '+escape(speaker)+'</p><label>O que deseja registrar?<select name="section" required><option value="">Selecione</option>'+options+'</select></label>'+
    '<fieldset data-section="tema" hidden disabled><legend>Tema e eixos</legend><p>'+(realized?'Preencha os campos ausentes. O conteúdo existente e os fatos históricos serão preservados.':'Preencha os campos ausentes. Quando completo, o tema seguirá o fluxo temático vigente.')+'</p>'+themeFields+'</fieldset>'+
    '<fieldset data-section="material" hidden disabled><legend>Arquivo principal</legend><input aria-label="Arquivo principal" type="file" name="material" accept=".pdf,.ppt,.pptx,.odp" required></fieldset>'+
    '<fieldset data-section="foto" hidden disabled><legend>Foto</legend><input aria-label="Foto da apresentação" type="file" name="foto" accept=".jpg,.jpeg,.png,.webp" required></fieldset>'+
    '<fieldset data-source hidden disabled><legend>Recebimento institucional</legend>'+
    '<label>Como o arquivo foi recebido?<select name="receiptChannel" required><option value="">Selecione</option>'+channelOptions+'</select></label>'+
    '<label data-receipt-complement>Complemento da procedência<input name="receiptComplement" maxlength="1000" placeholder="Opcional (obrigatório quando selecionar Outro)"></label>'+
    '<label>Data e hora do recebimento<select name="receivedAtPrecision" required>'+
    '<option value="EXACT">Informar data e hora exatas</option>'+
    '<option value="DATE_ONLY">Informar somente a data</option>'+
    '<option value="UNKNOWN_HISTORICAL">Data original não registrada no histórico</option>'+
    '</select></label>'+
    '<label data-receipt-exact>Recebido em (data e hora)<input name="receivedAt" type="datetime-local" required></label>'+
    '<label data-receipt-date hidden>Data do recebimento<input name="receivedDate" type="date" disabled></label>'+
    '<p class="muted-inline" data-receipt-unknown hidden>Nenhuma data histórica será inventada; o sistema registrará automaticamente a data do ateste administrativo.</p>'+
    '</fieldset>'+
    '<label>Justificativa administrativa<textarea name="motivo" required maxlength="2000"></textarea></label><button type="submit">Confirmar registro</button></form>';
}
export function syncReceiptFields(form:HTMLFormElement):void {
  const source=form.querySelector<HTMLFieldSetElement>('fieldset[data-source]');
  if(!source||source.disabled)return;
  const channel=(form.elements.namedItem('receiptChannel') as HTMLSelectElement|null)?.value||'';
  const complement=form.elements.namedItem('receiptComplement') as HTMLInputElement|null;
  if(complement)complement.required=channel==='Outro';
  const precision=((form.elements.namedItem('receivedAtPrecision') as HTMLSelectElement|null)?.value||'EXACT').toUpperCase();
  const exactWrap=form.querySelector<HTMLElement>('[data-receipt-exact]');
  const dateWrap=form.querySelector<HTMLElement>('[data-receipt-date]');
  const unknownNote=form.querySelector<HTMLElement>('[data-receipt-unknown]');
  const receivedAt=form.elements.namedItem('receivedAt') as HTMLInputElement|null;
  const receivedDate=form.elements.namedItem('receivedDate') as HTMLInputElement|null;
  const isExact=precision==='EXACT',isDateOnly=precision==='DATE_ONLY',isUnknown=precision==='UNKNOWN_HISTORICAL';
  if(exactWrap)exactWrap.hidden=!isExact;
  if(receivedAt){receivedAt.disabled=!isExact;receivedAt.required=isExact;}
  if(dateWrap)dateWrap.hidden=!isDateOnly;
  if(receivedDate){receivedDate.disabled=!isDateOnly;receivedDate.required=isDateOnly;}
  if(unknownNote)unknownNote.hidden=!isUnknown;
}
export function selectSection(form:HTMLFormElement):void {
  const section=(form.elements.namedItem('section') as HTMLSelectElement).value;
  for(const group of form.querySelectorAll<HTMLFieldSetElement>('fieldset')){
    const enabled=group.hasAttribute('data-source')?['material','foto'].includes(section):group.dataset.section===section;
    group.disabled=!enabled;group.hidden=!enabled;
  }
  syncReceiptFields(form);
}
export function receiptEvidence(data:FormData,now=Date.now()){
  const legacyRef=String(data.get('reference')||'').trim();
  const channel=String(data.get('receiptChannel')||'').trim();
  const complement=String(data.get('receiptComplement')||'').trim();
  let reference=legacyRef;
  if(channel||!legacyRef){
    if(!channel)throw Error('Selecione como o arquivo foi recebido.');
    if(channel==='Outro'&&!complement)throw Error('Informe o complemento da procedência quando selecionar Outro.');
    reference=complement?channel+' — '+complement:channel;
  }
  const precisionRaw=String(data.get('receivedAtPrecision')||'EXACT').trim().toUpperCase();
  if(precisionRaw==='UNKNOWN_HISTORICAL'){
    return {reference,receivedAt:null,receivedAtPrecision:'UNKNOWN_HISTORICAL' as const};
  }
  if(precisionRaw==='DATE_ONLY'){
    const receivedDate=String(data.get('receivedDate')||'').trim();
    const todayCuiaba=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
    if(!/^\d{4}-\d{2}-\d{2}$/.test(receivedDate)||!Number.isFinite(Date.parse(receivedDate+'T00:00:00Z'))||new Date(receivedDate+'T00:00:00Z').toISOString().slice(0,10)!==receivedDate||receivedDate>todayCuiaba){
      throw Error('Informe uma data de recebimento válida e não futura.');
    }
    return {reference,receivedAtPrecision:'DATE_ONLY' as const,receivedDate};
  }
  const raw=String(data.get('receivedAt')||'').trim();
  const normalized=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)?raw+':00-04:00':/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(raw)?raw+'-04:00':raw;
  const receivedAt=Date.parse(normalized);
  if(!reference||!Number.isSafeInteger(receivedAt)||receivedAt<=0||receivedAt>now)throw Error('Informe a procedência e uma data e hora de recebimento até o momento atual.');
  return {reference,receivedAt,receivedAtPrecision:'EXACT' as const};
}
export function documentaryRecord(record: {title?:string;summary?:string;recordedAt?:string}|undefined, escape:Escape):string {
  if(!record)return '';
  return '<section data-theme-documentary-record><strong>Registro documental posterior — sem aprovação temática</strong><p>'+escape(record.title||'')+'</p><p>'+escape(record.summary||'')+'</p><small>Registrado em '+escape(record.recordedAt?new Date(record.recordedAt).toLocaleString('pt-BR'):'')+'</small></section>';
}

export function protectExistingTheme(form:HTMLFormElement,item:Record<string,unknown>):void {
  const fields:Record<string,string>={tituloApresentacao:'tema',observacoes:'resumoTema',eixoTematicoPrincipal:'eixoTematicoPrincipal',eixoTematicoSecundario:'eixoTematicoSecundario'};
  for(const [name,key] of Object.entries(fields)){
    const field=form.elements.namedItem(name) as HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement|null;
    if(!field||!item[key]||(name==='tituloApresentacao'&&item.tituloPlaceholder===true))continue;
    // Disabled controls are omitted; the Core merges missing fields under CAS.
    field.disabled=true;field.dataset.preserved='true';
  }
}
