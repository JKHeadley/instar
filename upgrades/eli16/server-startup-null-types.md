# Nine startup values are type-checked properly again

Earlier today the server's startup function was close to the size where the type checker gives up, so twelve blocks of it were moved into their own small functions. That worked, but it had one side effect the reviewer noticed. Six values in the startup function (and, a full check found, three more) start out empty and are filled in inside one of those moved blocks. The type checker does not look inside the moved blocks when it follows the main function, so it concluded those values are always empty everywhere after that point.

Nothing broke, because the program itself still fills the values in and uses them exactly as before. But it meant that if someone later wrote code using one of those values, the checker would no longer catch a mistake in it, because it believed the value could never be there.

This change writes the nine starting values slightly differently: still empty at the start, but with the note "this may hold the real thing later" attached. The checker now treats them as "either empty or the real thing", which is what they are.

The program the server runs is exactly the same as before; the change only affects what the checker sees. A check over the whole startup file found ten places where the checker had wrongly treated one of these values as always empty, and none after the change. The startup function also stays well under the checker's limit.
