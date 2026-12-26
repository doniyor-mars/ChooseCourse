import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {identity,brandStyle} from '../src/lib/brand.js'
import brands from '../src/lib/brands.json' with {type:'json'}
import {findCourses,defaults} from '../src/lib/catalog.js'
import {filtersFrom} from '../src/lib/history.js'

test('Brand files and Registan aliases',async()=>{
  for(const [name,brand] of Object.entries(brands)){
    if(brand.logo)assert.ok((await readFile('public'+brand.logo)).length>0)
    assert.equal(brandStyle({name})['--school'],brand.color)
  }
  assert.deepEqual(identity({name:'Registan'}),identity({name:'Registon'}))
})
test('Duration and trial filters require matching evidence',()=>{
  const item={format:'online',title:'Course',center:'School',path:[],branches:[],duration_text:'6 months',trial:true}
  const filters=filtersFrom({...defaults,duration:'6 months',trial:'yes'})
  const found=findCourses([item,{...item,trial:null},{...item,duration_text:'2 months'}],filters)
  assert.equal(found.length,1)
})
