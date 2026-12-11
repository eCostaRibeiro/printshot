# PrintShot 1280x768

Extensão para Chrome (Manifest V3) que captura a aba ativa em PNG e salva a imagem e seus metadados diretamente na pasta de downloads, sem abrir a caixa de diálogo.

## Instalação

1. Abra `chrome://extensions` no Chrome.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione esta pasta.
4. Clique no ícone da extensão para capturar a aba atual.

O atalho `Alt+Shift+S` está associado à ação da extensão, a mesma acionada ao clicar no ícone. Se o navegador não o registrar automaticamente, configure-o na página de atalhos de extensões e associe-o à ação do PrintShot.

Cada captura gera dois arquivos com o mesmo nome-base:

- `PrintShot_<data>.png`: captura em 1280×768 CSS pixels com uma faixa de evidência.
- `PrintShot_<data>.json`: horário UTC, título e URL, viewport, navegador/versão, plataforma e User-Agent completo.

A extensão restaura as dimensões da aba após capturar. Sites responsivos podem reorganizar o conteúdo para o viewport de 1280×768.

## Permissões

- `activeTab`: atua somente na aba em que o usuário clicou na extensão.
- `debugger`: aplica o viewport exato e lê os metadados do navegador para a captura.
- `downloads`: salva o PNG e o JSON diretamente na pasta de downloads.

Os dados são processados localmente e não são enviados a servidores. O JSON inclui a URL completa, que pode conter informações sensíveis em parâmetros de consulta. O User-Agent vem do contexto da página e pode ser reduzido ou alterado; não é uma prova autenticada do ambiente.

## Limitações e publicação

Não funciona em páginas internas do Chrome, na Chrome Web Store ou em outras páginas protegidas pelo navegador. O Chrome também pode impedir a captura quando outra sessão de depuração já está conectada à aba.

Para publicar na Chrome Web Store, ainda será necessário preparar a ficha da loja (descrição, imagens e capturas de tela), preencher as declarações de privacidade no painel e fornecer uma política de privacidade caso a loja a solicite. Esses itens de publicação são separados dos arquivos necessários para carregar a extensão localmente.
