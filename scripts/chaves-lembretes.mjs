// Gera os dois segredos dos lembretes (RFC 0014) e copia um de cada vez, sem mostrar
// na tela e sem gravar em arquivo. Rode no Mac, no seu Terminal:
//
//   node scripts/chaves-lembretes.mjs
//
// Rodar de novo cria segredos novos. Trocar a VAPID_PRIVATE_KEY desliga os lembretes
// em todos os aparelhos: cada pessoa precisa ligar outra vez.
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import readline from 'node:readline/promises';

const copiar = (texto)=>{
  if(spawnSync('pbcopy', {input: texto}).status !== 0){
    console.error('Não deu para copiar. Este script precisa do pbcopy, que só existe no Mac.');
    process.exit(1);
  }
};
if(!process.stdin.isTTY){
  console.error('Rode direto no Terminal: ele espera você colar cada valor.');
  process.exit(1);
}

const ecdh = crypto.createECDH('prime256v1');
ecdh.generateKeys();
// Um privado que começa em zero sai com menos de 32 bytes.
const privada = Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32).toString('base64url');
const segredo = crypto.randomBytes(32).toString('base64url');
const sql = `do $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'lembretes_segredo';
  if v_id is null then perform vault.create_secret('${segredo}', 'lembretes_segredo');
  else perform vault.update_secret(v_id, '${segredo}');
  end if;
end $$;
select count(*) = 1 as guardado from vault.secrets where name = 'lembretes_segredo';`;

const passos = [
  [privada, 'Na Vercel (Settings → Environment Variables), crie VAPID_PRIVATE_KEY, só em Production, e cole.'],
  [segredo, 'Ainda na Vercel, crie LEMBRETES_SEGREDO, só em Production, e cole.'],
  [sql, 'No Supabase (SQL Editor → New query), cole e rode. Tem que voltar "true". Depois apague essa consulta do editor.']
];
const rl = readline.createInterface({input: process.stdin, output: process.stdout});
for(const [i, [valor, texto]] of passos.entries()){
  copiar(valor);
  process.stdout.write(`\n${i + 1} de ${passos.length}. Já está copiado. ${texto}\n`);
  await rl.question('   Colou? Aperte Enter para o próximo. ');
}
copiar('');
rl.close();
process.stdout.write('\nPronto. A área de transferência foi limpa.\n');
