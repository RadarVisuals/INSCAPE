// The LUKSO indexer in memory. It knows which works a profile holds; about
// makers, transfers and followers it has nothing to tell.
export function createIndexer() {
  const works = [];

  const holding = (work, profile) => ({
    id: `${profile}-${work.address}`, profile_id: profile, balance: '1',
    asset_id: work.address, baseAsset_id: null, token_id: null, baseAsset: null, token: null,
    asset: {
      id: work.address, name: work.name, lsp4TokenName: work.name, lsp4TokenType: 1,
      isLSP7: true, isCollection: false, description: '', error: null,
      images: [{ index: 0, url: `ipfs://${work.cid}`, src: `ipfs://${work.cid}`, width: work.width, height: work.height,
        fileType: 'image/png', method: null, data: null, error: null }],
      icons: [], assets: [], attributes: [],
      lsp4Creators: [{ profile_id: profile, profile: { name: work.maker } }],
    },
  });

  // Only the filter by address matters here; a search by name finds everything.
  const askedFor = filter => {
    const wanted = (filter?._or || []).map(part => part.asset_id?._eq).filter(Boolean);
    return wanted.length ? works.filter(work => wanted.includes(work.address)) : works;
  };

  function holdings({ profile, limit, offset, filter }) {
    const held = askedFor(filter).filter(work => work.holder === profile);
    return {
      Hold: held.slice(offset, offset + limit).map(work => holding(work, profile)),
      Hold_aggregate: { aggregate: { count: held.length } },
    };
  }

  // Every other list is empty, and its count is nought.
  const nothing = query => Object.fromEntries([...query.matchAll(/^ {2}([A-Z]\w+)\(/gmu)]
    .map(([, name]) => [name, name.endsWith('_aggregate') ? { aggregate: { count: 0 } } : []]));

  return {
    addWork: work => works.push(work),
    answer: ({ query, variables }) => ({ data: query.includes('InscapeEnvioProfileAssets') ? holdings(variables) : nothing(query) }),
  };
}
