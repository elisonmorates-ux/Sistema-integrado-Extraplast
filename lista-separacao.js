// EXTRAPLAST V1.38.18 — LISTAS DE SEPARAÇÃO DE MATERIAIS POR OP.
(function(){
const SEP={aux:[],mov:[],mp:[],listas:[],linhas:[],detalhes:[],selecionada:0,busy:false};
const sepNum=v=>opxNumero(v);
const sepMsg=(m,e)=>opxAviso(m,!!e);
function sepSaldo(tipo,id){
 if(tipo==='MP')return SEP.mp.filter(x=>Number(x.materia_prima_id)===Number(id)).reduce((a,x)=>a+Math.max(0,Number(x.quantidade||0)-Number(x.reservado||0)-Number(x.bloqueado||0)),0);
 return SEP.mov.filter(x=>Number(x.item_id)===Number(id)).reduce((a,x)=>a+(String(x.tipo||'').toLowerCase()==='entrada'?Number(x.quantidade||0):String(x.tipo||'').toLowerCase()==='saida'?-Number(x.quantidade||0):0),0);
}
async function sepCarregar(){
 try{
  const r=await Promise.all([
   sb.from('itens').select('*').eq('ativo',true).order('codigo').limit(3000),
   sb.from('movimentacoes').select('item_id,tipo,quantidade').limit(10000),
   sb.from('estoque_mp').select('materia_prima_id,quantidade,reservado,bloqueado,lote').limit(10000),
   sb.from('listas_separacao_op').select('*').order('criado_em',{ascending:false}).limit(500)
  ]);
  for(const x of r)if(x.error)throw x.error;
  SEP.aux=r[0].data||[];SEP.mov=r[1].data||[];SEP.mp=r[2].data||[];SEP.listas=r[3].data||[];
  const opSelect=document.getElementById('sepOP');if(opSelect){const keep=opSelect.value;opSelect.innerHTML='<option value="">Selecione uma OP...</option>'+OPX.ops.filter(x=>x.status!=='CONCLUIDA').map(x=>'<option value="'+Number(x.id)+'">'+E(x.numero)+'</option>').join('');if(keep)opSelect.value=keep;}
  sepCatalogo();sepRascunho();sepListas();
  if(SEP.selecionada)await sepAbrirLista(SEP.selecionada,false);
 }catch(e){sepMsg('Falha ao carregar listas/cadastros: '+e.message,true)}
}
function sepCatalogo(){
 const tipo=document.getElementById('sepTipo')?.value||'MP',el=document.getElementById('sepMaterial');if(!el)return;
 const arr=tipo==='MP'?mps:SEP.aux;
 el.innerHTML='<option value="">Selecione o material...</option>'+arr.filter(x=>x.ativo!==false).map(x=>'<option value="'+Number(x.id)+'">'+E(x.codigo)+' · '+E(x.descricao)+'</option>').join('');
 sepSaldoPreview();
}
function sepSaldoPreview(){
 const tipo=document.getElementById('sepTipo')?.value||'MP',id=Number(document.getElementById('sepMaterial')?.value||0),arr=tipo==='MP'?mps:SEP.aux,item=arr.find(x=>Number(x.id)===id),el=document.getElementById('sepSaldo');
 if(el)el.textContent=item?'Saldo disponível consultado: '+F(sepSaldo(tipo,id))+' '+(item.unidade||'')+'. Validado novamente na confirmação.':'Selecione um material para consultar o saldo.';
}
function sepAdd(){
 const tipo=document.getElementById('sepTipo')?.value||'MP',id=Number(document.getElementById('sepMaterial')?.value||0),q=sepNum(document.getElementById('sepQtd')?.value),obs=(document.getElementById('sepItemObs')?.value||'').trim(),arr=tipo==='MP'?mps:SEP.aux,item=arr.find(x=>Number(x.id)===id);
 if(!item)return sepMsg('Selecione um material cadastrado.',true);
 if(!Number.isFinite(q)||q<=0||Math.round(q*1000)/1000!==q)return sepMsg('Informe uma quantidade positiva com até 3 casas decimais.',true);
 const old=SEP.linhas.find(x=>x.tipo_item===tipo&&Number(x.item_id)===id);
 if(old){old.quantidade+=q;if(obs)old.observacao=[old.observacao,obs].filter(Boolean).join(' · ')}
 else SEP.linhas.push({tipo_item:tipo,item_id:id,codigo:item.codigo,descricao:item.descricao,unidade:item.unidade||'',quantidade:q,observacao:obs});
 document.getElementById('sepQtd').value='';document.getElementById('sepItemObs').value='';sepRascunho();
}
function sepRemover(i){SEP.linhas.splice(Number(i),1);sepRascunho()}
function sepRascunho(){
 const el=document.getElementById('sepRascunho');if(!el)return;
 el.innerHTML=SEP.linhas.length?'<div class="tw"><table><thead><tr><th>Tipo</th><th>Código</th><th>Material</th><th>Qtd.</th><th>Un.</th><th>Saldo atual*</th><th></th></tr></thead><tbody>'+SEP.linhas.map((x,i)=>'<tr><td>'+(x.tipo_item==='MP'?'MP':'Almox.')+'</td><td>'+E(x.codigo)+'</td><td>'+E(x.descricao)+(x.observacao?'<div class="muted">'+E(x.observacao)+'</div>':'')+'</td><td>'+F(x.quantidade)+'</td><td>'+E(x.unidade)+'</td><td>'+F(sepSaldo(x.tipo_item,x.item_id))+'</td><td><button class="prod-action-delete" type="button" onclick="sepRemover('+i+')">Remover</button></td></tr>').join('')+'</tbody></table></div><p class="muted">* Saldo informativo; a disponibilidade será validada novamente ao concluir.</p>':'<p class="muted">Nenhum material adicionado à lista.</p>';
 const b=document.getElementById('sepSalvar');if(b)b.disabled=!SEP.linhas.length||!podeAlterar('PRODUCAO');
}
async function sepSalvar(){
 if(SEP.busy)return;if(!podeAlterar('PRODUCAO'))return sepMsg('Sem permissão ALTERAR em Produção.',true);
 const op=Number(document.getElementById('sepOP')?.value||0),resp=(document.getElementById('sepResponsavel')?.value||'').trim(),obs=(document.getElementById('sepObs')?.value||'').trim();
 if(!op)return sepMsg('Selecione uma OP em andamento.',true);if(resp.length<2)return sepMsg('Informe o responsável pela separação.',true);if(!SEP.linhas.length)return sepMsg('Adicione os materiais necessários.',true);
 if(!confirm('CRIAR LISTA DE SEPARAÇÃO?\\nOP: '+(OPX.ops.find(x=>x.id===op)?.numero||op)+'\\nResponsável: '+resp+'\\nMateriais: '+SEP.linhas.length+'\\n\\nNenhum estoque será baixado agora.'))return;
 SEP.busy=true;const b=document.getElementById('sepSalvar');if(b)b.disabled=true;
 try{
  const items=SEP.linhas.map(x=>({tipo_item:x.tipo_item,item_id:x.item_id,quantidade:x.quantidade,observacao:x.observacao||''}));
  const r=await sb.rpc('criar_lista_separacao_op',{p_op_id:op,p_responsavel:resp,p_observacao:obs,p_itens:items});if(r.error)throw r.error;
  SEP.linhas=[];document.getElementById('sepResponsavel').value='';document.getElementById('sepObs').value='';
  await sepCarregar();sepMsg('Lista #'+r.data.lista_id+' criada e disponibilizada. Estoque ainda não foi alterado.');
 }catch(e){sepMsg('Não foi possível criar a lista: '+e.message,true)}
 finally{SEP.busy=false;sepRascunho()}
}
function sepListas(){
 const pend=document.getElementById('sepPendentes'),done=document.getElementById('sepConcluidas');if(!pend||!done)return;
 const draw=st=>SEP.listas.filter(x=>x.status===st).map(x=>{
  const op=OPX.ops.find(o=>Number(o.id)===Number(x.op_id));
  return '<tr><td><b>#'+x.id+'</b></td><td>'+E(op?.numero||('OP #'+x.op_id))+'</td><td>'+E(x.responsavel||'—')+'</td><td>'+new Date(x.criado_em).toLocaleString('pt-BR')+'</td><td>'+(st==='SEPARADA'?E(x.separado_por||'—'):'<span class="badge a">Aguardando</span>')+'</td><td><button class="sec" type="button" onclick="sepAbrirLista('+x.id+')">Abrir lista</button></td></tr>';
 }).join('')||'<tr><td colspan="6">Nenhuma lista nesta situação.</td></tr>';
 pend.innerHTML=draw('AGUARDANDO_SEPARACAO');done.innerHTML=draw('SEPARADA');
}
async function sepAbrirLista(id,rolar=true){
 SEP.selecionada=Number(id);const box=document.getElementById('sepDetalhe');if(!box)return;box.innerHTML='<p class="muted">Carregando lista...</p>';
 try{
  const r=await sb.from('listas_separacao_op_itens').select('*').eq('lista_id',Number(id)).order('id');if(r.error)throw r.error;SEP.detalhes=r.data||[];
  const h=SEP.listas.find(x=>Number(x.id)===Number(id)),op=OPX.ops.find(x=>Number(x.id)===Number(h?.op_id));if(!h)throw new Error('Lista não encontrada');
  const done=h.status==='SEPARADA';
  box.innerHTML='<div class="prod-help"><b>Lista #'+h.id+' · OP '+E(op?.numero||h.op_id)+'</b><br>Responsável: '+E(h.responsavel)+' · Criada em '+new Date(h.criado_em).toLocaleString('pt-BR')+(h.observacao?'<br>Observação: '+E(h.observacao):'')+(done?'<br><span class="recmp-ok">Separada por '+E(h.separado_por||'—')+' em '+new Date(h.separado_em).toLocaleString('pt-BR')+'</span>':'')+'</div><div class="tw"><table><thead><tr><th>Tipo</th><th>Código</th><th>Material</th><th>Quantidade integral</th><th>Un.</th><th>Observação</th></tr></thead><tbody>'+SEP.detalhes.map(x=>'<tr><td>'+(x.tipo_item==='MP'?'MP':'Almox.')+'</td><td>'+E(x.codigo)+'</td><td>'+E(x.descricao)+'</td><td><b>'+F(x.quantidade_solicitada)+'</b></td><td>'+E(x.unidade||'')+'</td><td>'+E(x.observacao||'')+'</td></tr>').join('')+'</tbody></table></div>'+(done?'<div class="actions"><button class="sec" onclick="sepImprimir('+h.id+')">Imprimir lista</button></div>':'<div class="form" style="margin-top:12px"><div><label>Nome de quem realizou a separação *</label><input id="sepQuem" placeholder="Nome do separador"></div></div><div class="actions"><button class="pri" type="button" onclick="sepConcluir('+h.id+')">✓ Concluir separação e baixar todos os itens</button><button class="sec" type="button" onclick="sepImprimir('+h.id+')">Imprimir lista</button></div><p class="muted">Confirmação integral: se faltar saldo de qualquer material, nenhuma baixa será realizada.</p>');
  if(rolar)box.scrollIntoView({behavior:'smooth',block:'start'});
 }catch(e){box.innerHTML='<p class="recmp-danger">Falha ao abrir lista: '+E(e.message)+'</p>'}
}
async function sepConcluir(id){
 if(SEP.busy)return;if(!podeAlterar('PRODUCAO'))return sepMsg('Sem permissão ALTERAR em Produção.',true);
 const nome=(document.getElementById('sepQuem')?.value||'').trim();if(nome.length<2)return sepMsg('Informe o nome de quem realizou a separação.',true);
 const h=SEP.listas.find(x=>Number(x.id)===Number(id));if(!h)return sepMsg('Lista não encontrada.',true);
 if(!confirm('CONFIRMAR SEPARAÇÃO INTEGRAL?\\nLista: #'+id+'\\nOP: '+(OPX.ops.find(o=>Number(o.id)===Number(h.op_id))?.numero||h.op_id)+'\\nSeparador: '+nome+'\\n\\nTodos os materiais serão baixados. Se faltar saldo de qualquer item, nenhuma baixa será realizada.'))return;
 SEP.busy=true;
 try{
  const r=await sb.rpc('concluir_lista_separacao_op',{p_lista_id:Number(id),p_separado_por:nome});if(r.error)throw r.error;if(!r.data?.ok)throw new Error('Banco não confirmou a conclusão.');
  await load();await sepCarregar();sepMsg(r.data.ja_separada?'Lista já estava concluída; nenhuma baixa duplicada.':'Lista #'+id+' concluída. Todos os materiais foram baixados e vinculados à OP.');
  await sepAbrirLista(id,false);
 }catch(e){sepMsg('Separação não concluída. Nenhum item foi baixado: '+e.message,true)}
 finally{SEP.busy=false}
}
function sepImprimir(id){
 const h=SEP.listas.find(x=>Number(x.id)===Number(id)),op=OPX.ops.find(o=>Number(o.id)===Number(h?.op_id));if(!h)return;
 const rows=SEP.detalhes.map(x=>'<tr><td>'+E(x.tipo_item==='MP'?'Matéria-prima':'Almoxarifado')+'</td><td>'+E(x.codigo)+'</td><td>'+E(x.descricao)+'</td><td>'+F(x.quantidade_solicitada)+'</td><td>'+E(x.unidade||'')+'</td><td></td></tr>').join('');
 const w=window.open('','_blank');if(!w)return sepMsg('Permita pop-ups para imprimir a lista.',true);
 w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Lista de Separação #'+id+'</title><style>body{font:14px Arial;padding:24px;color:#111}h1{font-size:21px}table{border-collapse:collapse;width:100%;margin-top:18px}th,td{border:1px solid #777;padding:9px;text-align:left}th{background:#eee}.assin{margin-top:38px;display:flex;gap:60px}.assin div{width:45%;border-top:1px solid #333;padding-top:8px}</style></head><body><h1>EXTRAPLAST · LISTA DE SEPARAÇÃO #'+id+'</h1><p><b>OP:</b> '+E(op?.numero||h.op_id)+' &nbsp; <b>Responsável:</b> '+E(h.responsavel)+' &nbsp; <b>Data:</b> '+new Date(h.criado_em).toLocaleString('pt-BR')+'</p><table><thead><tr><th>Tipo</th><th>Código</th><th>Material</th><th>Quantidade</th><th>Un.</th><th>Conferência / Observação</th></tr></thead><tbody>'+rows+'</tbody></table><div class="assin"><div>Separado por</div><div>Conferido por</div></div><script>window.onload=function(){window.print()}</script></body></html>');w.document.close();
}
window.sepCatalogo=sepCatalogo;window.sepSaldoPreview=sepSaldoPreview;window.sepAdd=sepAdd;window.sepSalvar=sepSalvar;window.sepCarregar=sepCarregar;window.sepRemover=sepRemover;window.sepAbrirLista=sepAbrirLista;window.sepConcluir=sepConcluir;window.sepImprimir=sepImprimir;
window.opxAbrirListasSeparacao=function(){
 if(nivelModulo('PRODUCAO')==='NENHUM')return sepMsg('Seu usuário não possui acesso à Produção.',true);
 OPX.tela='separacao';opxAplicarTela();sepCarregar();
};
const aplicarBase=opxAplicarTela;
opxAplicarTela=function(){
 aplicarBase();
 const panel=document.getElementById('opxPainel_separacao'),home=document.getElementById('prodHome'),nav=document.getElementById('prodNav'),title=document.getElementById('prodNavTitle'),bread=document.getElementById('prodBread');
 if(panel)panel.hidden=OPX.tela!=='separacao';
 if(OPX.tela==='separacao'){if(home)home.hidden=true;if(nav)nav.hidden=false;if(title)title.textContent='Listas de Separação';if(bread)bread.textContent='Produção / Listas de Separação';}
};
const renderBase=renderProducao;
renderProducao=function(){
 renderBase();
 const grid=document.querySelector('#prodHome .prod-home-grid');
 if(grid&&!document.getElementById('sepHomeCard'))grid.insertAdjacentHTML('beforeend','<button id="sepHomeCard" type="button" class="prod-home-card" onclick="opxAbrirListasSeparacao()"><span class="prod-home-icon" aria-hidden="true">📋</span><h4>Listas de Separação</h4><p>Prepare materiais para cada OP, acompanhe a separação e efetue a baixa integral dos estoques na confirmação.</p><span class="prod-home-go">Criar ou consultar listas →</span></button>');
 const shell=document.querySelector('#producaoBody .prod-shell');
 if(shell&&!document.getElementById('opxPainel_separacao')){
  const opOptions=OPX.ops.filter(x=>x.status!=='CONCLUIDA').map(x=>'<option value="'+Number(x.id)+'">'+E(x.numero)+'</option>').join('');
  shell.insertAdjacentHTML('beforeend','<div class="opx-panel" id="opxPainel_separacao" hidden><div class="box"><div class="actions" style="justify-content:space-between"><div><h3>Nova lista de separação</h3><p class="muted">Monte uma lista vinculada a uma OP. O estoque não será alterado ao salvar.</p></div><button class="sec" type="button" onclick="sepCarregar()">Atualizar listas</button></div><div class="form"><div><label>Ordem de produção *</label><select id="sepOP"><option value="">Selecione uma OP...</option>'+opOptions+'</select></div><div><label>Responsável pela separação *</label><input id="sepResponsavel" placeholder="Nome do responsável"></div><div><label>Tipo de material *</label><select id="sepTipo" onchange="sepCatalogo()"><option value="MP">Matéria-prima (MP)</option><option value="ALMOXARIFADO">Materiais auxiliares (cadastro existente)</option></select></div><div><label>Material cadastrado *</label><select id="sepMaterial" onchange="sepSaldoPreview()"><option value="">Carregando...</option></select><div class="muted" id="sepSaldo">Selecione um material para consultar o saldo.</div></div><div><label>Quantidade solicitada *</label><input id="sepQtd" inputmode="decimal" placeholder="Quantidade"></div><div><label>Observação do item</label><input id="sepItemObs" placeholder="Medida, cor ou especificação"></div><div style="grid-column:1/-1"><button class="sec" type="button" onclick="sepAdd()">+ Adicionar material</button></div><div style="grid-column:1/-1"><label>Observações gerais</label><textarea id="sepObs" rows="2" placeholder="Instruções para o separador (opcional)"></textarea></div></div><div id="sepRascunho" style="margin-top:14px"></div><div class="actions"><button class="pri" id="sepSalvar" type="button" onclick="sepSalvar()">Salvar e disponibilizar lista</button></div></div><div class="box"><h3>Listas aguardando separação</h3><div class="tw"><table><thead><tr><th>Lista</th><th>OP</th><th>Responsável</th><th>Criada em</th><th>Status</th><th></th></tr></thead><tbody id="sepPendentes"></tbody></table></div></div><div class="box"><h3>Listas concluídas</h3><div class="tw"><table><thead><tr><th>Lista</th><th>OP</th><th>Responsável</th><th>Criada em</th><th>Separado por</th><th></th></tr></thead><tbody id="sepConcluidas"></tbody></table></div></div><div class="box" id="sepDetalhe"><p class="muted">Selecione uma lista para visualizar os materiais e confirmar a separação.</p></div></div>');
 }
 if(OPX.tela==='separacao')opxAplicarTela();
};
})();