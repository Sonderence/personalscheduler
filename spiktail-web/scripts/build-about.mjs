// Public page metadata is included in the initial HTML for link previews.
// Read only build output and the already-public fictional screenshot; no env/secrets.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const dist=new URL('../dist/',import.meta.url);
const original=await readFile(new URL('index.html',dist),'utf8');
const title='Spiketail — Product overview';
const description='Spiketail is an independent full-stack calendar and task project covering interaction design, secure accounts, recurring events, private synchronization, testing, and deployment.';
const metadata=`<meta name="description" content="${description}" />
    <link rel="canonical" href="https://spiketailtasks.com/about" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Spiketail" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="https://spiketailtasks.com/about" />
    <meta property="og:image" content="https://spiketailtasks.com/social/spiketail-preview.png" />
    <meta property="og:image:alt" content="Spiketail Week View with fictional sample events and tasks" />
    <meta property="og:image:width" content="1600" />
    <meta property="og:image:height" content="845" />
    <meta name="twitter:card" content="summary_large_image" />`;
const html=original.replace(/<title>[^<]*<\/title>/,`<title>${title}</title>`).replace('</head>',`${metadata}\n  </head>`);
await mkdir(new URL('about/',dist),{recursive:true});
await mkdir(new URL('social/',dist),{recursive:true});
await writeFile(new URL('about/index.html',dist),html);
await mkdir(new URL('try/',dist),{recursive:true});
await mkdir(new URL('support/',dist),{recursive:true});
await writeFile(new URL('support/index.html',dist),original.replace(/<title>[^<]*<\/title>/,'<title>Help &amp; support · Spiketail</title>'));
await writeFile(new URL('try/index.html',dist),original.replace(/<title>[^<]*<\/title>/,'<title>Try Spiketail — Interactive preview</title>').replace('</head>','<meta name="robots" content="noindex, follow" />\n  </head>'));
await copyFile(new URL('../docs/readme/week-view.png',import.meta.url),new URL('social/spiketail-preview.png',dist));
console.log('Public overview HTML and sharing metadata generated.');
