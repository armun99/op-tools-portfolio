import mysql from 'mysql2';

const database = mysql.createConnection({
    host: '45.59.118.158',
    user: 'root',
    password: 'your_root_password',
    database: 'trondatabase',
    port: 3306
});

const oldAddressBook = {
    'TQ2unJXz3d5jAKUoECXd6grJ8TGM5BwqfX': 'L1',
    'tq2unjxz3d5jakuoecxd6grj8tgm5bwqfx': 'L1',
    '0x6ee490cfb877f3c2a6792487c6c7fcf32044552a': 'H BSC old',
    '0xe4fb46b495a859c864907b3053dc1ef6094bf122': 'H BSC',
    '0xb7b0eb5d4fe3c4bc0d822d775d87a2c5080db761': 'L BSC',
    '0xa99fa0b0f8a9cb0d21b573be5d6fedff08538706': 'BONSAI 1',
    '0x864115cb04a084e33da92f58ac2230bae2711c67': 'BONSAI 2',
    '0x4ed0565efbaebe98818b0cc9a86c5d5db047dc8b': 'BONSAI 3',
    '0x1e573007f351e7bc09c9206674a190a61f7a3abd': 'BONSAI 4',
    '0x8b69f8101d881e56d3023ac49065700737402a7c': 'BONSAI 5',
    '0x99cef373e0bd092d06d5ccc15e06c0325942ebb7': 'S old',
    '0xc874ca348dccf93238017ef57565dbca85074485': 'L ETH',
    'tpagncyockdrfa6yfhur1grcysmhur88jq': 'H old',
    'trryfGvrzuUvJYRe9UaA8KqxjgVSwU9m6L': 'L',
    'tr31wvns4ungyvmgunzdwhxahf27cwgaes': 'KC',
    'tvg6pxtqzn8k6m4k9y4skqfdtvmfdq953': 'GATE ANAND',
    'tugyzsk7idk1ubjxvt2zjt7ryg6hczeeef': 'GATE KATHY',
    'tzbbarg2lvpmapfqyiztn4myb8hbvives8': 'GATE GLOBAL',
    'tkpn4qsq6q1fkkf67ljz2qmnskrlxgi9tp': 'KC',
    'tnvkmhti1wdfwd7srhqzgaeg1mrek4wcg': 'BONSAI',
    'tsgqaea3hlykYJgWMkYyHMvUnwCFdGkvUf': 'S old',
    'ty4atrmkeg5wNedG8WgkZc7NW7SxwfKN': 'S',
    'tba6cypyjizwA9XdC7Ubgc5F1bxrQ7SqPt': 'GATE',
    'ttahfkqhusbplr6pjkxzcrevkcj19p4fun': 'F',
    '0x2e02cf930374dfe0fca6ab2e0ae9af498f0eeb5f': 'H ETH old',
    '0xdec723ffd070d8896482b1cae15f1fb295b91c2c': 'H ETH',
    '0x293f522e26a3036325e64169f3a90c489ab98484': 'BONSAI',
    '1fmyznqvdwapjgfw8amjwmiFY1VNCYuKzZ': 'H BTC',
    'bc1qk9djsgp3nl55afm0kf9d0xugaqxf7z5kw9jc86': 'L BTC',
    'bc1q7dl62gyuft66jgjd8rcmrw85rvjljvjgks92d7': 'L BTC',
    'bc1q82g6rc6wnaq7c2mqgu04pkamxzz8zuynz5gk98': 'L BTC',
    '0x0d0707963952f2fba59dd06f2b425ace40b492fe': 'GATE',
    '0:9731f2c7a941457edd586f6a366b1f3ada2a1f34f9c5fe5e14d8907233e9d128': 'H TON',
    '0:8e8e6a30711570e74307eda43ded0972910a8602c85899066b45f84310937935': 'S TON',
    '0:c6431a3510aa4a34b9728becef8a2d529c7e0277f742421fb40e31a18233e71f': 'N TON',
    '0x248d1f67baffc1ddefda3eeed073556b7db3e74a': 'H POL',
    '0x9c6c1f03d3ab0484be9221621321a20b5f7cdd6d': 'L POL',
    '0xce496096ae91cb2dadab1f9b96ea037466695b2b': 'L OP OLD',
    '0x3c280749c8ec306810d7a0520ec94d73d4c28fdd': 'H OP OLD',
    '0x246da24d937d9c47208d49c19d14acb2e098cb40':'L OP',
    '0xc85c49179afed076353284d75a128bff6315098c': 'H OP',
    '0x63a75a833fc54263552500f0af4cc8a1e64de72c': 'H ARB',
    '0xb5190584ca77857864b51406347b82bc851ff386': 'L ARB',
    '0x089628a8facd3d56987fd53b117c57482cb78032': 'H FTM',
    '0x2a9232112b1ae899803910bee83fc3da8f3e2829': 'L FTM',
    'ty4atrmksmeg5wnedg8wgkzc7nw7sxwfkn': 'S',
    '0:34d02f688a9f539076c57588181a2d78f6f8453df759cb162e5a61e8e9d0f59a': 'TK-1-TON',
    '0:8bb8e216a1086ccb904d0728c324ed01abd3e08cb93a3a5415a1707158cc7175': 'H TON',
    '0:a9eaa51271251807ae84c4322595af247e75293f970b67fce1cb89e538f0be7e': 'H TON',
    '0:ceed630f513b0996d7307c14d4950b7e08c06d569d1334c809a6736866f3016e' : 'H TON',
    '0:446d226c6a94a8400132c5f3a6f3987b6f5e20a0965ba59d8c809822cf204e84': 'H TON',
    '0:f6157438efd76750afca7a0e05c530d8327f03adfd90ca087030929f3b8423ff': 'H TON',
    '0:17846940d60757f9ea81e8295ea615237474b17cd8f432df5f9c2c3cce5d57b6': 'H TON',
    '0:4a1c253473f07ac67a21e8c42d93004ada5ad29b874a371d8f09d18bdf7f7f8d': 'H TON',
    '0:9e227a8d2f3d551e34c272f3374fab5e1da23235a5395e19cba0767a3ce2cda6': 'H TON',
    '0:82fe6147f7870396fe3ae3a5e7730404b9be015b3b46e7b0286a6d48ca708b06': 'H TON',
    '9uq8argk62wvkqpushyymjvlwqauysdjcvks2c6rdu5b': 'H SOL',
    '9uq8arGk62WvkqPUSHyymJvLWQAUYSdjcvkS2c6rdu5B': 'H SOL',
    '0x0595db3a47bf1a0d34d1fc23cc4e69f0d01672f9': 'L1 ETH',
    '0xf678a501b9166b4a4cfe58b6fcbbb179d4435a30': 'L1 BSC',
    '0x0b6d907f5cb2de0566e12dff2a065ec462c0e4a4': 'H SONIC',
    '0xc3ee39a29e5cca63324a8ea1137d895514810e03': 'H ARB',
    '0x1b82df0b7771733b6a6bf226dd3f87cdc22c3df5': 'L ARB',
    '0x2a3caac4a4abdbcdbb3c518eff31bd8f4d7fbd88': 'L POL',
    '0x25164c8e19befabd4eb8d3b5855e6b725ee658e7': 'H POL',
    'j6z56nfupmu32oiszcyxttsbpjabi4jdfmmqsdavmng1': 'L SOL',
    'ehrah6xet8swxtw3jmYs1BTCLzcPmxuLRHsLtkPye85T': 'S SOL',
    '0x84a6517497050ef784d8fbc591b8437906cc443b': 'S',
    'tsmfufcft6zuqgfndg7htbasmdzpihcgfm': 'H',
    '0x8fede5452155c54c4faa3877c97c7b1bb75626f7': 'T1 ETH',
    '0x9883e2c324ce83f0207a9c5a0af25612f5402704': 'T2 ETH',
    '0xa9db8d84b920983cc6407f0ca03763900af08fa5': 'T3 ETH',
    '0x5bc7db693cdcb06c81fc4ff279929bd6e48f7cf9': 'T fee ETH',
    '0xf5ae5a12a9d93338ed65aebfd4581ed49776f694': 'T1 BSC',
    '0x56b4a37c9f5661fca68604333ee8cbf84c628d6d': 'T2 BSC',
    '0x7aa12683314dac77e1864b5bc9ae609d91975ac7': 'T3 BSC',
    '39yixfnxhtgvfu7adkt9h35v3ex9jpah9ih49rnpdqcx': 'T1',
    'b4detximdqhzpmtrk34dpbi2946uy14sccgznrvcbkde': 'T2',
    'tcbvrfxwwwm6d1fw6sg6yl2kzjwiwqtpvn': 'T2',
    'barzwzcc9s1thqkxnn26dswwhxn7dapwsbth9dtkeadw': 'T3',
    '0x9fa2d3511650a05599ef413eb284f943df9b3301': 'k',
    '0xf688a254a5b9ef56a1b6b250205347ace5671b77': 'M',
    '0x2f609520c96483adc6d0441afec922f47f2c50f9': 'T1',
    'trd11hke4xmvdivhpesd4htrpi2gfsfkwn': 'T1',
    'tduy9dzunpyxkuyg1qdxzhdkgmecvmdm3t': 'FEE SPEND',
    '0x352c446b81f6b44205e8a20c3c6fa4a47ff617b8': 'ST-2-Sonic-S2',
    '0x20b18edbf332aaae67d9b5b6b7858cf96e36437e': 'T2',
    'tk6eewfdvz93apajhkjg77qz6vszltnk2w': 'T3',
    '0x8581091dd5ef8a5c34977e84969cab95e6aa8437':'T1',
    '0x4a329c35a4a3c955ded9477fa8bc1bd29c3b2def':'T1',
    'tr31wvns4ungyvmgundzwhxahf27cwgaes' : 'KC',
    '0x2976fbc522c9315f640bd2486f123e96e854cf79': 'T1',
    '0x14641d9ea8e222c953ae610f5540c224d512cccf': 'T2',
    'rLH8gRrW6iu3gQ3bjeiLR2tpBJH5U7Wory': 'L OLD',
    'rw7JZSKCuSC1aAe74NtQesd1iEA5zEYnZq': 'L S2',
    'r37zRfdC1iJJoE4Sd8iLiJPpsMjzcPQvVF': 'H',
    'rL63izGSb8Xr3R86RXVeyXg5hQy4x4UTxo' : 'H OLD',
    '0x7c1724fe3dff2ca802158b52bd393952b65063cd': 'T3',
    '0xb754157ed211dde946bbf2fcd2a38cf186ff458f': 'T2',
    '0x65b3370a1a997943afe671246fe803ba6b7b204d': 'T3',
    '0xb266d3b33f6f34e1eaf3f95705db881fe9adf847': 'T2',
    '0x481dd14d11303c6498da5575f38a760713ccb5cd': 'T3',
    '0xb266d3b33f6f34e1eaf3f95705db881fe9adf847': 'T2',
    
};

async function migrateAddressBook() {
    const values = Object.entries(oldAddressBook);
    
    try {
        console.log('Starting migration of', values.length, 'addresses...');
        
        for (const [address, label] of values) {
            try {
                // Using direct SQL query since we're using the 'book' table
                await new Promise((resolve, reject) => {
                    const sql = 'INSERT INTO book (address, label) VALUES (?, ?) ON DUPLICATE KEY UPDATE label = VALUES(label)';
                    database.query(sql, [address, label], (err, result) => {
                        if (err) {
                            reject(err);
                        } else {
                            resolve(result);
                            console.log(`✓ Migrated ${address} => ${label}`);
                        }
                    });
                });
            } catch (error) {
                console.error(`✗ Failed to migrate ${address}:`, error.message);
            }
        }
        
        console.log('Migration completed!');
    } catch (error) {
        console.error('Migration failed:', error);
    } finally {
        // Close the database connection before exiting
        database.end(() => {
            process.exit(0);
        });
    }
}

// Run the migration
console.log('Starting address book migration...');
migrateAddressBook(); 