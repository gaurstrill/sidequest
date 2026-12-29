import test from 'node:test'
import assert from 'node:assert/strict'
import { inviteLink,questLink,whatsapp } from './src/invites.ts'

const code='b'.repeat(64)
const base='https://example.invalid/sidequest/?private=coffee#invite='+code
test('WhatsApp preview HTTP target carries neither token nor query',()=>{
  const share=new URL(whatsapp(base,code))
  assert.equal(share.origin,'https://wa.me')
  const link=inviteLink(base,code)
  assert.equal(share.searchParams.get('text'),'A Sidequest Favour for you. Open privately: '+link)
  const url=new URL(link)
  assert.equal(url.hash,'#invite='+code)
  assert.ok(questLink(url.hash))
  url.hash=''
  assert.equal(url.href,'https://example.invalid/sidequest/')
})
test('updates contain only a generic message and a location-free quest entry point',()=>{
  const message=new URL(whatsapp(base)).searchParams.get('text')!
  assert.equal(message,'Your Sidequest Favour has an update. https://example.invalid/sidequest/#quests')
  assert.ok(questLink('#quests'))
  assert.equal(questLink(''),false)
})
