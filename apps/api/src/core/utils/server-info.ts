import type { AppConfig } from '../types/app.types.js';

export default async function serverInfo(
  config: AppConfig['server'],
  print = true
) {
  let messageInfo = `\nServer started. Your host is available at:\n\n`;

  if (config.host === '0.0.0.0' || config.host === '*') {
    const { networkInterfaces } = await import('node:os');

    for (const network of Object.entries(networkInterfaces())) {
      const addresses = network[1];

      if (!addresses) continue;

      for (const info of addresses) {
        if (info.family === 'IPv4') {
          if (config.port === 80 || config.port === 443) {
            messageInfo += ` - http://${info.address}\n`;
          } else {
            messageInfo += ` - http://${info.address}:${config.port.toString()}\n`;
          }
        }
      }
    }

    return;
  }

  if (config.port === 80 || config.port === 443) {
    messageInfo += ` - http://${config.host}\n`;
  } else {
    messageInfo += ` - http://${config.host}:${config.port.toString()}\n`;
  }

  if (print) console.log(messageInfo);

  return messageInfo;
}
