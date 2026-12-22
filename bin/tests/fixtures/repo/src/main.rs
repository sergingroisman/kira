src/main.rs do repo-fake da R0b1 — existe de propósito (âncora 1 do fixture 900101).

A linha 214 aqui em baixo é o alvo da âncora src/main.rs:214:

fn handle_retry() {
    let token = fetch_token();
    retry_with(token).await;
}
