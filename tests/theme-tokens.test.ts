import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {themeCss,normalizeTheme} from '../server/themes.ts'

const registry=JSON.parse(readFileSync('design/themes/theme-tokens.json','utf8'))
const reference=JSON.parse(readFileSync('evals/theme-token-contrast.json','utf8'))
const luminance=(hex:string)=>{
  const linear=hex.slice(1).match(/../g)!.map(channel=>{
    const value=parseInt(channel,16)/255
    return value<=.04045?value/12.92:((value+.055)/1.055)**2.4
  })
  return .2126*linear[0]+.7152*linear[1]+.0722*linear[2]
}
test('TH10/TH17 canonical CSS, fallback and all theme contrast reference pairs',()=>{
  assert.equal(themeCss(),readFileSync('design/themes/theme-tokens.css','utf8').replace(/\r\n/g,'\n'))
  assert.equal(normalizeTheme(undefined),'classic')
  assert.equal(normalizeTheme('obsolete'),'classic')
  assert.equal(normalizeTheme('system'),'system')
  for(const {theme,checks} of reference.results){
    const preset=registry.themes.find((entry:{id:string})=>entry.id===theme)
    assert.ok(preset)
    const color=(name:string)=>name.startsWith('chart-')?preset.categorical[Number(name.slice(6))-1]:preset.status[name]??preset[name]
    for(const {pair,minimum} of checks){
      const [a,b]=pair.split('/').map((key:string)=>luminance(color(key)))
      assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=minimum,theme+' '+pair)
    }
  }
})
