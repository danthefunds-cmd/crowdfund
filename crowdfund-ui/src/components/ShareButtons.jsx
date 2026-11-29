import { useState } from 'react';
import { copyText, fundUrl } from '../lib';
import Icon from './Icon';

export default function ShareButtons({ fund }) {
  const [copied, setCopied] = useState(false);
  const url = fundUrl(fund.id);
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Please support "${fund.title}": ${url}`)}`;

  async function copy() {
    if (await copyText(url)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div className="share-buttons">
      <button type="button" className="btn btn-outline" onClick={copy}>
        <Icon name={copied ? 'check' : 'link'} size={18} />
        {copied ? 'Link copied' : 'Copy link'}
      </button>
      <a className="btn btn-outline" href={whatsapp} target="_blank" rel="noopener noreferrer">
        <Icon name="chat" size={18} />
        WhatsApp
      </a>
    </div>
  );
}
