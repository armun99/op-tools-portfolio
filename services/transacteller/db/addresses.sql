CREATE TABLE IF NOT EXISTS TransactellerAddresses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(255) NOT NULL,
    network VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_network (network),
    INDEX idx_address (address)
);

-- TRX Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('TSmFUFCFt6ZuqgFNDG7HTBaSMDzPihCGFM', 'TRX'),
('TRRYfGVrzuUvJYRe9UaA8KqxjgVSwU9m6L', 'TRX'),
('TSgQAea3HLykYJgWMkYyHMvUnwCFdGkvUf', 'TRX'),
('TY4AtRMKsmEg5wNedG8WgkZc7NW7SxwfKN', 'TRX'),
('TQ2unJXz3d5jAKUoECXd6grJ8TGM5BwqfX', 'TRX');

-- BNB Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('0xe4fb46b495a859c864907b3053dc1ef6094bf122', 'BNB'),
('0x84a6517497050ef784d8fbc591b8437906cc443b', 'BNB'),
('0xb7b0eb5d4fe3c4bc0d822d775d87a2c5080db761', 'BNB'),
('0xf678a501b9166b4a4cfe58b6fcbbb179d4435a30', 'BNB'),
('0x99cef373e0bd092d06d5ccc15e06c0325942ebb7', 'BNB');

-- ETH Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('0x2e02cf930374dfe0fca6ab2e0ae9af498f0eeb5f', 'ETH'),
('0xc874ca348dccf93238017ef57565dbca85074485', 'ETH'),
('0x84a6517497050ef784d8fbc591b8437906cc443b', 'ETH'),
('0x0595db3a47bf1a0d34d1fc23cc4e69f0d01672f9', 'ETH'),
('0x99cef373e0bd092d06d5ccc15e06c0325942ebb7', 'ETH'),
('0xdec723ffd070d8896482b1cae15f1fb295b91c2c', 'ETH');

-- BTC Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('1FMyZnqvDwapjGFw8AmJwMiFY1VNCYuKzZ', 'BTC'),
('bc1qk9djsgp3nl55afm0kf9d0xugaqxf7z5kw9jc86', 'BTC'),
('bc1q7dl62gyuft66jgjd8rcmrw85rvjljvjgks92d7', 'BTC'),
('bc1q82g6rc6wnaq7c2mqgu04pkamxzz8zuynz5gk98', 'BTC');

-- TON Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('0:9731f2c7a941457edd586f6a366b1f3ada2a1f34f9c5fe5e14d8907233e9d128', 'TON'),
('0:a9eaa51271251807ae84c4322595af247e75293f970b67fce1cb89e538f0be7e', 'TON'),
('0:34d02f688a9f539076c57588181a2d78f6f8453df759cb162e5a61e8e9d0f59a', 'TON');

-- ARB Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('0xc3ee39a29e5cca63324a8ea1137d895514810e03', 'ARB'),
('0xb5190584ca77857864b51406347b82bc851ff386', 'ARB'),
('0x84a6517497050ef784d8fbc591b8437906cc443b', 'ARB'),
('0x99cef373e0bd092d06d5ccc15e06c0325942ebb7', 'ARB'),
('0x1b82df0b7771733b6a6bf226dd3f87cdc22c3df5', 'ARB');

-- OP Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('0xc85c49179afed076353284d75a128bff6315098c', 'OP'),
('0xce496096ae91cb2dadab1f9b96ea037466695b2b', 'OP'),
('0x246da24d937d9c47208d49c19d14acb2e098cb40', 'OP');

-- POL Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('0x25164c8e19befabd4eb8d3b5855e6b725ee658e7', 'POL'),
('0x9c6c1f03d3ab0484be9221621321a20b5f7cdd6d', 'POL'),
('0x84a6517497050ef784d8fbc591b8437906cc443b', 'POL'),
('0x2a3caac4a4abdbcdbb3c518eff31bd8f4d7fbd88', 'POL'),
('0x99cef373e0bd092d06d5ccc15e06c0325942ebb7', 'POL');

-- FTM Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('0x089628a8facd3d56987fd53b117c57482cb78032', 'FTM'),
('0x2a9232112b1ae899803910bee83fc3da8f3e2829', 'FTM'),
('0x84a6517497050ef784d8fbc591b8437906cc443b', 'FTM'),
('0x99cef373e0bd092d06d5ccc15e06c0325942ebb7', 'FTM'),
('0x0b6d907f5cb2de0566e12dff2a065ec462c0e4a4', 'FTM'),
('0x352c446b81f6b44205e8a20c3c6fa4a47ff617b8', 'FTM');

-- SOL Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('9uq8arGk62WvkqPUSHyymJvLWQAUYSdjcvkS2c6rdu5B', 'SOL'),
('J6Z56nFupmU32oiszCyXTtsbPJabi4JDfmmQsDavmng1', 'SOL'),
('EhraH6xET8sWxtw3jmyS1BTCLzcPmxuLRHsLtkPye85T', 'SOL');

-- XRP Network Addresses
INSERT INTO wallet_addresses (address, network) VALUES
('r37zRfdC1iJJoE4Sd8iLiJPpsMjzcPQvVF', 'XRP'),
('rw7JZSKCuSC1aAe74NtQesd1iEA5zEYnZq', 'XRP'),
('rLH8gRrW6iu3gQ3bjeiLR2tpBJH5U7Wory', 'XRP'),
('rL63izGSb8Xr3R86RXVeyXg5hQy4x4UTxo', 'XRP'); 